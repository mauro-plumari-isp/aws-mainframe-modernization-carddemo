//! `Money` replaces COBOL `PIC S9(n)V99` (zoned or COMP-3) amounts.
//!
//! * In MongoDB it is stored as `Decimal128` (exact, sortable, aggregatable).
//! * In JSON (human readable serializers) it is a string such as `"-12.50"`,
//!   so no precision is lost in the browser.
//!
//! The MongoDB driver serializes documents with the raw (non human readable)
//! BSON serializer, so `insert_one`/`replace_one` store `Decimal128`.
//! When building update documents by hand use [`Money::to_bson`].

use std::fmt;
use std::ops::{Add, AddAssign, Neg, Sub, SubAssign};
use std::str::FromStr;

use mongodb::bson::{Bson, Decimal128};
use rust_decimal::{Decimal, RoundingStrategy};
use serde::de::{self, MapAccess, Visitor};
use serde::{Deserialize, Deserializer, Serialize, Serializer};

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Default)]
pub struct Money(pub Decimal);

impl Money {
    pub const ZERO: Money = Money(Decimal::ZERO);

    pub fn new(d: Decimal) -> Self {
        Money(d)
    }

    pub fn from_cents(cents: i64) -> Self {
        Money(Decimal::new(cents, 2))
    }

    pub fn value(&self) -> Decimal {
        self.0
    }

    /// Normalises to 2 decimal places using COBOL `ROUNDED` semantics
    /// (round half away from zero).
    pub fn rounded(&self) -> Money {
        Money(
            self.0
                .round_dp_with_strategy(2, RoundingStrategy::MidpointAwayFromZero),
        )
    }

    /// Normalises to 2 decimal places by truncation, which is what a COBOL
    /// `COMPUTE`/`MOVE` into `PIC S9(n)V99` does without `ROUNDED`.
    pub fn truncated(&self) -> Money {
        Money(self.0.round_dp_with_strategy(2, RoundingStrategy::ToZero))
    }

    pub fn to_decimal128(&self) -> Decimal128 {
        let mut d = self.0;
        if d.scale() < 2 {
            d.rescale(2);
        }
        Decimal128::from_str(&d.to_string())
            .expect("rust_decimal always formats as a valid decimal128")
    }

    pub fn to_bson(&self) -> Bson {
        Bson::Decimal128(self.to_decimal128())
    }

    pub fn is_negative(&self) -> bool {
        self.0.is_sign_negative() && !self.0.is_zero()
    }

    pub fn is_zero(&self) -> bool {
        self.0.is_zero()
    }
}

impl fmt::Display for Money {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut d = self.0;
        if d.scale() < 2 {
            d.rescale(2);
        }
        write!(f, "{d}")
    }
}

impl FromStr for Money {
    type Err = rust_decimal::Error;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        let s = s.trim();
        Decimal::from_str(s)
            .or_else(|_| Decimal::from_scientific(s))
            .map(Money)
    }
}

impl From<Decimal> for Money {
    fn from(d: Decimal) -> Self {
        Money(d)
    }
}

impl From<Money> for Decimal {
    fn from(m: Money) -> Self {
        m.0
    }
}

impl From<Money> for Bson {
    fn from(m: Money) -> Self {
        m.to_bson()
    }
}

impl Add for Money {
    type Output = Money;
    fn add(self, rhs: Money) -> Money {
        Money(self.0 + rhs.0)
    }
}
impl Sub for Money {
    type Output = Money;
    fn sub(self, rhs: Money) -> Money {
        Money(self.0 - rhs.0)
    }
}
impl Neg for Money {
    type Output = Money;
    fn neg(self) -> Money {
        Money(-self.0)
    }
}
impl AddAssign for Money {
    fn add_assign(&mut self, rhs: Money) {
        self.0 += rhs.0;
    }
}
impl SubAssign for Money {
    fn sub_assign(&mut self, rhs: Money) {
        self.0 -= rhs.0;
    }
}
impl std::iter::Sum for Money {
    fn sum<I: Iterator<Item = Money>>(iter: I) -> Money {
        iter.fold(Money::ZERO, |a, b| a + b)
    }
}

impl Serialize for Money {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        if serializer.is_human_readable() {
            serializer.serialize_str(&self.to_string())
        } else {
            self.to_decimal128().serialize(serializer)
        }
    }
}

impl<'de> Deserialize<'de> for Money {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        struct MoneyVisitor;
        impl<'de> Visitor<'de> for MoneyVisitor {
            type Value = Money;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str("a decimal amount (string, number or BSON Decimal128)")
            }
            fn visit_str<E: de::Error>(self, v: &str) -> Result<Money, E> {
                Money::from_str(v).map_err(E::custom)
            }
            fn visit_i64<E: de::Error>(self, v: i64) -> Result<Money, E> {
                Ok(Money(Decimal::from(v)))
            }
            fn visit_u64<E: de::Error>(self, v: u64) -> Result<Money, E> {
                Ok(Money(Decimal::from(v)))
            }
            fn visit_f64<E: de::Error>(self, v: f64) -> Result<Money, E> {
                Decimal::try_from(v)
                    .map(|d| Money(d).rounded())
                    .map_err(E::custom)
            }
            fn visit_map<A: MapAccess<'de>>(self, map: A) -> Result<Money, A::Error> {
                let b = Bson::deserialize(de::value::MapAccessDeserializer::new(map))?;
                match b {
                    Bson::Decimal128(d) => {
                        Money::from_str(&d.to_string()).map_err(de::Error::custom)
                    }
                    other => Err(de::Error::custom(format!(
                        "expected Decimal128, got {other:?}"
                    ))),
                }
            }
        }
        deserializer.deserialize_any(MoneyVisitor)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use mongodb::bson::{self, doc};
    use rust_decimal_macros::dec;

    #[derive(Serialize, Deserialize, Debug, PartialEq)]
    struct W {
        amt: Money,
    }

    #[test]
    fn json_roundtrip_is_string() {
        let w = W {
            amt: Money(dec!(-12.5)),
        };
        let s = serde_json::to_string(&w).unwrap();
        assert_eq!(s, r#"{"amt":"-12.50"}"#);
        let back: W = serde_json::from_str(&s).unwrap();
        assert_eq!(back.amt.0, dec!(-12.50));
        let n: W = serde_json::from_str(r#"{"amt": 10.25}"#).unwrap();
        assert_eq!(n.amt.0, dec!(10.25));
    }

    #[test]
    fn raw_bson_roundtrip_is_decimal128() {
        let w = W {
            amt: Money(dec!(1940.00)),
        };
        let raw = bson::to_raw_document_buf(&w).unwrap();
        let d: bson::Document = raw.to_document().unwrap();
        assert!(matches!(d.get("amt"), Some(Bson::Decimal128(_))));
        let back: W = bson::from_slice(raw.as_bytes()).unwrap();
        assert_eq!(back, w);
        let back2: W = bson::from_document(d).unwrap();
        assert_eq!(back2, w);
    }

    #[test]
    fn decimal128_in_doc_deserializes() {
        let d = doc! { "amt": Money(dec!(3.07)).to_bson() };
        let w: W = bson::from_document(d).unwrap();
        assert_eq!(w.amt.0, dec!(3.07));
    }

    #[test]
    fn rounding() {
        assert_eq!(Money(dec!(1.005)).rounded().0, dec!(1.01));
        assert_eq!(Money(dec!(-1.005)).rounded().0, dec!(-1.01));
        assert_eq!(Money(dec!(1.009)).truncated().0, dec!(1.00));
    }
}

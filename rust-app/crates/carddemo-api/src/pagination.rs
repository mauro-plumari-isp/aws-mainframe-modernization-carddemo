use serde::{de, Deserialize, Deserializer, Serialize};

pub const MAX_PAGE_SIZE: usize = 200;

/// Deserializes an optional `usize` from either an integer or a string
/// (required because `serde_urlencoded` buffers flattened fields as strings).
fn deserialize_opt_usize<'de, D>(deserializer: D) -> Result<Option<usize>, D::Error>
where
    D: Deserializer<'de>,
{
    struct OptUsizeVisitor;

    impl<'de> de::Visitor<'de> for OptUsizeVisitor {
        type Value = Option<usize>;

        fn expecting(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
            f.write_str("an optional non-negative integer")
        }

        fn visit_none<E: de::Error>(self) -> Result<Self::Value, E> {
            Ok(None)
        }

        fn visit_unit<E: de::Error>(self) -> Result<Self::Value, E> {
            Ok(None)
        }

        fn visit_some<D2: Deserializer<'de>>(self, d: D2) -> Result<Self::Value, D2::Error> {
            d.deserialize_any(self)
        }

        fn visit_u64<E: de::Error>(self, v: u64) -> Result<Self::Value, E> {
            Ok(Some(v as usize))
        }

        fn visit_i64<E: de::Error>(self, v: i64) -> Result<Self::Value, E> {
            if v < 0 {
                return Err(E::custom("must be non-negative"));
            }
            Ok(Some(v as usize))
        }

        fn visit_str<E: de::Error>(self, v: &str) -> Result<Self::Value, E> {
            let trimmed = v.trim();
            if trimmed.is_empty() {
                return Ok(None);
            }
            trimmed.parse::<usize>().map(Some).map_err(E::custom)
        }
    }

    deserializer.deserialize_any(OptUsizeVisitor)
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PageParams {
    #[serde(default, deserialize_with = "deserialize_opt_usize")]
    pub page: Option<usize>,
    #[serde(default, deserialize_with = "deserialize_opt_usize")]
    pub page_size: Option<usize>,
}

impl PageParams {
    pub fn resolve(&self, default_page_size: usize) -> (usize, usize, u64) {
        let page = self.page.unwrap_or(1).max(1);
        let page_size = self
            .page_size
            .unwrap_or(default_page_size)
            .clamp(1, MAX_PAGE_SIZE);
        let skip = ((page - 1) * page_size) as u64;
        (page, page_size, skip)
    }
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PageResponse<T> {
    pub items: Vec<T>,
    pub page: usize,
    pub page_size: usize,
    pub has_prev: bool,
    pub has_next: bool,
}

impl<T> PageResponse<T> {
    /// Builds a page response from a slice fetched with `limit = page_size + 1`.
    pub fn from_fetched(mut items: Vec<T>, page: usize, page_size: usize) -> Self {
        let has_next = items.len() > page_size;
        if has_next {
            items.truncate(page_size);
        }
        Self {
            items,
            page,
            page_size,
            has_prev: page > 1,
            has_next,
        }
    }
}

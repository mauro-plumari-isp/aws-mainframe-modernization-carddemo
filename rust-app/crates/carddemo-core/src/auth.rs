//! Password handling for USRSEC users (replaces the plain-text
//! SEC-USR-PWD comparison in COSGN00C).

use argon2::Argon2;
use password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString};

/// COSGN00C upper-cases both user id and password before the lookup.
pub fn normalize_credential(s: &str) -> String {
    s.trim().to_uppercase()
}

pub fn hash_password(plain: &str) -> anyhow::Result<String> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(normalize_credential(plain).as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| anyhow::anyhow!("password hashing failed: {e}"))
}

pub fn verify_password(plain: &str, hash: &str) -> bool {
    PasswordHash::new(hash)
        .map(|parsed| {
            Argon2::default()
                .verify_password(normalize_credential(plain).as_bytes(), &parsed)
                .is_ok()
        })
        .unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hash_and_verify_case_insensitive() {
        let h = hash_password("PASSWORD").unwrap();
        assert!(verify_password("password", &h));
        assert!(!verify_password("passwor", &h));
    }
}

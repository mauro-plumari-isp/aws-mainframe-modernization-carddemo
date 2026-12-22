//! Shared domain model for the CardDemo Rust migration.
//!
//! Every record layout here is derived from a COBOL copybook in `app/cpy/`.
//! See `rust-app/docs/MAPPING.md` for the field-by-field mapping.

pub mod auth;
pub mod dates;
pub mod db;
pub mod fixed;
pub mod models;
pub mod money;
pub mod zoned;

pub use db::Db;
pub use money::Money;

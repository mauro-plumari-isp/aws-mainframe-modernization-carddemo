//! Helpers to read/write fixed-width (LRECL) records, the way COBOL
//! `FD`/`01` layouts map onto sequential files.

/// Cursor over a fixed-width record. Fields are taken in copybook order.
pub struct FixedReader<'a> {
    line: &'a str,
    pos: usize,
}

impl<'a> FixedReader<'a> {
    pub fn new(line: &'a str) -> Self {
        Self { line, pos: 0 }
    }

    /// Raw field of `len` bytes (padded with nothing if the line is short).
    pub fn raw(&mut self, len: usize) -> &'a str {
        let start = self.pos.min(self.line.len());
        let end = (self.pos + len).min(self.line.len());
        self.pos += len;
        &self.line[start..end]
    }

    /// `PIC X(n)` with trailing spaces removed.
    pub fn text(&mut self, len: usize) -> String {
        self.raw(len).trim_end().to_string()
    }

    pub fn skip(&mut self, len: usize) {
        self.pos += len;
    }

    pub fn position(&self) -> usize {
        self.pos
    }
}

/// Builder for fixed-width output records.
#[derive(Default)]
pub struct FixedWriter {
    buf: String,
}

impl FixedWriter {
    pub fn new() -> Self {
        Self::default()
    }

    /// `PIC X(n)`: left-justified, space padded, truncated.
    pub fn text(&mut self, value: &str, len: usize) -> &mut Self {
        let v: String = value.chars().take(len).collect();
        self.buf.push_str(&format!("{v:<len$}"));
        self
    }

    pub fn raw(&mut self, value: &str) -> &mut Self {
        self.buf.push_str(value);
        self
    }

    pub fn filler(&mut self, len: usize) -> &mut Self {
        self.buf.push_str(&" ".repeat(len));
        self
    }

    pub fn finish(self) -> String {
        self.buf
    }
}

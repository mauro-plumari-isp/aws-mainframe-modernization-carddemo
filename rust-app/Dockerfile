# Builds all Rust binaries of the workspace into one runtime image:
# carddemo-api, carddemo-batch, carddemo-migrate.
ARG BASE_REGISTRY=public.ecr.aws/docker/library
FROM ${BASE_REGISTRY}/rust:1-bookworm AS build
WORKDIR /src
COPY Cargo.toml Cargo.lock ./
COPY crates ./crates
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/src/target \
    cargo build --release --locked --bins \
 && mkdir -p /out \
 && cp target/release/carddemo-api target/release/carddemo-batch target/release/carddemo-migrate /out/

FROM ${BASE_REGISTRY}/debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*
COPY --from=build /out/ /usr/local/bin/
ENV MONGODB_URI=mongodb://mongo:27017 MONGODB_DB=carddemo RUST_LOG=info
EXPOSE 8080
CMD ["carddemo-api"]

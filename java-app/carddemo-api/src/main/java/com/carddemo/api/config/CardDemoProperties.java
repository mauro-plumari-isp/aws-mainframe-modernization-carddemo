package com.carddemo.api.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("carddemo")
public record CardDemoProperties(Jwt jwt, Batch batch) {

    public record Jwt(String secret, Duration expiration) {
    }

    public record Batch(String url) {
    }
}

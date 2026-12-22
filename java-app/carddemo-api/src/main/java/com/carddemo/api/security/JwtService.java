package com.carddemo.api.security;

import com.carddemo.api.config.CardDemoProperties;
import com.carddemo.domain.model.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.Optional;
import javax.crypto.SecretKey;
import org.springframework.stereotype.Service;

@Service
public class JwtService {

    private final SecretKey key;
    private final CardDemoProperties.Jwt props;

    public JwtService(CardDemoProperties properties) {
        this.props = properties.jwt();
        this.key = props.secret() == null || props.secret().isBlank()
                ? Jwts.SIG.HS256.key().build()
                : Keys.hmacShaKeyFor(props.secret().getBytes(StandardCharsets.UTF_8));
    }

    public String issue(User user) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(user.getUserId())
                .claim("userType", user.getUserType())
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(props.expiration())))
                .signWith(key)
                .compact();
    }

    public Optional<Claims> parse(String token) {
        try {
            return Optional.of(Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload());
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}

package com.carddemo.api.auth;

import com.carddemo.api.security.JwtService;
import com.carddemo.api.web.ApiException;
import com.carddemo.domain.model.User;
import com.carddemo.domain.repository.UserRepository;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** COSGN00C – CardDemo signon. */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    public record SignonRequest(String userId, String password) {
    }

    public record SignonResponse(String token, String userId, String userType, String firstName, String lastName) {
    }

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthController(UserRepository users, PasswordEncoder passwordEncoder, JwtService jwtService) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @PostMapping("/signon")
    public SignonResponse signon(@RequestBody SignonRequest request) {
        if (request.userId() == null || request.userId().isBlank()) {
            throw ApiException.badRequest("Please enter User ID ...", "userId");
        }
        if (request.password() == null || request.password().isBlank()) {
            throw ApiException.badRequest("Please enter Password ...", "password");
        }
        String userId = request.userId().trim().toUpperCase(Locale.ROOT);
        String password = request.password().trim().toUpperCase(Locale.ROOT);
        User user = users.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "User not found. Try again ...", "userId"));
        if (!passwordEncoder.matches(password, user.getPasswordHash())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Wrong Password. Try again ...", "password");
        }
        return new SignonResponse(jwtService.issue(user), user.getUserId(), user.getUserType(),
                user.getFirstName(), user.getLastName());
    }
}

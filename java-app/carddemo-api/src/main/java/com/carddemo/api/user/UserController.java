package com.carddemo.api.user;

import static com.carddemo.api.cobol.CobolEdits.isBlank;

import com.carddemo.api.web.ApiException;
import com.carddemo.api.web.PageResponse;
import com.carddemo.domain.model.User;
import com.carddemo.domain.repository.UserRepository;
import java.util.Locale;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** COUSR00C (list), COUSR01C (add), COUSR02C (update), COUSR03C (delete) – admin only. */
@RestController
@RequestMapping("/api/users")
public class UserController {

    public record UserView(String userId, String firstName, String lastName, String userType, String message) {
        static UserView of(User u, String message) {
            return new UserView(u.getUserId(), u.getFirstName(), u.getLastName(), u.getUserType(), message);
        }
    }

    public record UserInput(String userId, String firstName, String lastName, String password, String userType) {
    }

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;

    public UserController(UserRepository users, PasswordEncoder passwordEncoder) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
    }

    @GetMapping
    public PageResponse<UserView> list(@RequestParam(required = false) String startUserId,
                                       @RequestParam(defaultValue = "0") int page,
                                       @RequestParam(defaultValue = "10") int size) {
        PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.max(size, 1), Sort.by("userId"));
        var result = isBlank(startUserId)
                ? users.findAll(pageable)
                : users.findByUserIdGreaterThanEqual(startUserId.trim().toUpperCase(Locale.ROOT), pageable);
        return PageResponse.of(result, u -> UserView.of(u, null));
    }

    private User find(String userId) {
        if (isBlank(userId)) {
            throw ApiException.badRequest("User ID can NOT be empty...", "userId");
        }
        return users.findById(userId.trim().toUpperCase(Locale.ROOT))
                .orElseThrow(() -> ApiException.notFound("User ID NOT found...", "userId"));
    }

    @GetMapping("/{userId}")
    public UserView view(@PathVariable String userId) {
        return UserView.of(find(userId), null);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public UserView add(@RequestBody UserInput r) {
        required(r.firstName(), "First Name can NOT be empty...", "firstName");
        required(r.lastName(), "Last Name can NOT be empty...", "lastName");
        required(r.userId(), "User ID can NOT be empty...", "userId");
        required(r.password(), "Password can NOT be empty...", "password");
        required(r.userType(), "User Type can NOT be empty...", "userType");
        String userId = r.userId().trim().toUpperCase(Locale.ROOT);
        if (users.existsById(userId)) {
            throw ApiException.conflict("User ID already exist...", "userId");
        }
        User user = users.insert(User.builder()
                .userId(userId)
                .firstName(r.firstName().trim())
                .lastName(r.lastName().trim())
                .passwordHash(passwordEncoder.encode(r.password().trim().toUpperCase(Locale.ROOT)))
                .userType(r.userType().trim().toUpperCase(Locale.ROOT))
                .build());
        return UserView.of(user, "User " + user.getUserId() + " has been added ...");
    }

    @PutMapping("/{userId}")
    public UserView update(@PathVariable String userId, @RequestBody UserInput r) {
        User user = find(userId);
        required(r.firstName(), "First Name can NOT be empty...", "firstName");
        required(r.lastName(), "Last Name can NOT be empty...", "lastName");
        required(r.userType(), "User Type can NOT be empty...", "userType");
        // Passwords are stored hashed, so a blank password keeps the current one.
        boolean passwordChanged = !isBlank(r.password())
                && !passwordEncoder.matches(r.password().trim().toUpperCase(Locale.ROOT), user.getPasswordHash());
        String userType = r.userType().trim().toUpperCase(Locale.ROOT);
        if (!passwordChanged && r.firstName().trim().equals(user.getFirstName())
                && r.lastName().trim().equals(user.getLastName()) && userType.equals(user.getUserType())) {
            throw ApiException.badRequest("Please modify to update ...", "firstName");
        }
        User saved = users.save(user.toBuilder()
                .firstName(r.firstName().trim())
                .lastName(r.lastName().trim())
                .userType(userType)
                .passwordHash(passwordChanged
                        ? passwordEncoder.encode(r.password().trim().toUpperCase(Locale.ROOT))
                        : user.getPasswordHash())
                .build());
        return UserView.of(saved, "User " + saved.getUserId() + " has been updated ...");
    }

    @DeleteMapping("/{userId}")
    public UserView delete(@PathVariable String userId) {
        User user = find(userId);
        users.delete(user);
        return UserView.of(user, "User " + user.getUserId() + " has been deleted ...");
    }

    private static void required(String value, String message, String field) {
        if (isBlank(value)) {
            throw ApiException.badRequest(message, field);
        }
    }
}

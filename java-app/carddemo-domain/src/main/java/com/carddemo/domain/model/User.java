package com.carddemo.domain.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

/**
 * CSUSR01Y SEC-USER-DATA (USRSEC KSDS, key SEC-USR-ID).
 * The password is stored as a BCrypt hash of the upper-cased clear text (COSGN00C upper-cases input).
 */
@Data
@Builder(toBuilder = true)
@NoArgsConstructor
@AllArgsConstructor
@Document("users")
public class User {
    public static final String TYPE_ADMIN = "A";
    public static final String TYPE_USER = "U";

    @Id
    private String userId;
    private String firstName;
    private String lastName;
    private String passwordHash;
    private String userType;

    public boolean isAdmin() {
        return TYPE_ADMIN.equals(userType);
    }
}

package com.carddemo.api.auth;

import java.util.List;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** COMEN01C (options from COMEN02Y) and COADM01C (options from COADM02Y). */
@RestController
@RequestMapping("/api/menu")
public class MenuController {

    public record MenuOption(int num, String name, String program, String path, boolean adminOnly) {
    }

    public record Menu(String userType, String title, List<MenuOption> options) {
    }

    // COPAUS0C (IMS/MQ authorizations) and COTRTLIC/COTRTUPC (Db2 tran types) are out of scope.
    static final List<MenuOption> USER_OPTIONS = List.of(
            new MenuOption(1, "Account View", "COACTVWC", "/accounts/view", false),
            new MenuOption(2, "Account Update", "COACTUPC", "/accounts/update", false),
            new MenuOption(3, "Credit Card List", "COCRDLIC", "/cards", false),
            new MenuOption(4, "Credit Card View", "COCRDSLC", "/cards/view", false),
            new MenuOption(5, "Credit Card Update", "COCRDUPC", "/cards/update", false),
            new MenuOption(6, "Transaction List", "COTRN00C", "/transactions", false),
            new MenuOption(7, "Transaction View", "COTRN01C", "/transactions/view", false),
            new MenuOption(8, "Transaction Add", "COTRN02C", "/transactions/add", false),
            new MenuOption(9, "Transaction Reports", "CORPT00C", "/reports", false),
            new MenuOption(10, "Bill Payment", "COBIL00C", "/billpayment", false));

    static final List<MenuOption> ADMIN_OPTIONS = List.of(
            new MenuOption(1, "User List (Security)", "COUSR00C", "/users", true),
            new MenuOption(2, "User Add (Security)", "COUSR01C", "/users/add", true),
            new MenuOption(3, "User Update (Security)", "COUSR02C", "/users/update", true),
            new MenuOption(4, "User Delete (Security)", "COUSR03C", "/users/delete", true),
            new MenuOption(5, "Batch Jobs (POSTTRAN/INTCALC/CREASTMT/TRANREPT)", "JCL", "/batch", true));

    @GetMapping
    public Menu menu(Authentication auth) {
        boolean admin = auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"));
        return admin
                ? new Menu("A", "Admin Menu", ADMIN_OPTIONS)
                : new Menu("U", "Main Menu", USER_OPTIONS);
    }
}

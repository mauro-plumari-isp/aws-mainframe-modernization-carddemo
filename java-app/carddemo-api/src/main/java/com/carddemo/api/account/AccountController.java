package com.carddemo.api.account;

import com.carddemo.api.account.AccountDtos.AccountUpdate;
import com.carddemo.api.account.AccountDtos.AccountView;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/accounts")
public class AccountController {

    private final AccountService service;

    public AccountController(AccountService service) {
        this.service = service;
    }

    /** COACTVWC. */
    @GetMapping("/{acctId}")
    public AccountView view(@PathVariable String acctId) {
        return service.view(acctId);
    }

    /** COACTUPC. */
    @PutMapping("/{acctId}")
    public AccountView update(@PathVariable String acctId, @RequestBody AccountUpdate request) {
        return service.update(acctId, request);
    }
}

package com.carddemo.domain.repository;

import com.carddemo.domain.model.Account;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface AccountRepository extends MongoRepository<Account, Long> {
}

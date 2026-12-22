package com.carddemo.domain.repository;

import java.util.Optional;
import com.carddemo.domain.model.Customer;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface CustomerRepository extends MongoRepository<Customer, Long> {
    Optional<Customer> findBySsn(String ssn);
}

package com.carddemo.domain.repository;

import com.carddemo.domain.model.TransactionType;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface TransactionTypeRepository extends MongoRepository<TransactionType, String> {
}

package com.carddemo.domain.repository;

import com.carddemo.domain.model.TransactionCategory;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface TransactionCategoryRepository extends MongoRepository<TransactionCategory, String> {
}

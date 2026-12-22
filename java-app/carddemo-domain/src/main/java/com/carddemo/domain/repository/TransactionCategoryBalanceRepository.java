package com.carddemo.domain.repository;

import java.util.List;
import com.carddemo.domain.model.TransactionCategoryBalance;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface TransactionCategoryBalanceRepository extends MongoRepository<TransactionCategoryBalance, String> {
    List<TransactionCategoryBalance> findByAcctIdOrderById(Long acctId);
}

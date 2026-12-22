package com.carddemo.domain.repository;

import java.util.List;
import com.carddemo.domain.model.DailyTransaction;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface DailyTransactionRepository extends MongoRepository<DailyTransaction, String> {
    List<DailyTransaction> findByStatusOrderBySeq(String status);

    long countByStatus(String status);
}

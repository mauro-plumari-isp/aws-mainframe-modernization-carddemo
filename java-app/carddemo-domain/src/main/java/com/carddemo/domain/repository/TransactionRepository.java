package com.carddemo.domain.repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import com.carddemo.domain.model.Transaction;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface TransactionRepository extends MongoRepository<Transaction, String> {
    Optional<Transaction> findTopByOrderByTranIdDesc();

    Optional<Transaction> findFirstByTranIdRegexOrderByTranIdDesc(String regex);

    Page<Transaction> findByTranIdGreaterThanEqual(String tranId, Pageable pageable);

    List<Transaction> findByCardNumOrderByTranId(String cardNum);

    List<Transaction> findByProcTsBetweenOrderByCardNumAscTranIdAsc(LocalDateTime from, LocalDateTime to);
}

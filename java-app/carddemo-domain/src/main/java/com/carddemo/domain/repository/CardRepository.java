package com.carddemo.domain.repository;

import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import com.carddemo.domain.model.Card;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface CardRepository extends MongoRepository<Card, String> {
    List<Card> findByAcctId(Long acctId);

    Page<Card> findByAcctId(Long acctId, Pageable pageable);

    Page<Card> findByCardNumGreaterThanEqual(String cardNum, Pageable pageable);

    Page<Card> findByAcctIdAndCardNumGreaterThanEqual(Long acctId, String cardNum, Pageable pageable);
}

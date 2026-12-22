package com.carddemo.domain.repository;

import java.util.List;
import java.util.Optional;
import com.carddemo.domain.model.CardXref;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface CardXrefRepository extends MongoRepository<CardXref, String> {
    Optional<CardXref> findFirstByAcctId(Long acctId);

    List<CardXref> findByAcctId(Long acctId);

    List<CardXref> findByCustId(Long custId);
}

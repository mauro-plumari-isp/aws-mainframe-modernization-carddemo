package com.carddemo.batch.repository;

import com.carddemo.batch.model.BatchStatementDoc;
import java.util.List;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface BatchStatementRepository extends MongoRepository<BatchStatementDoc, String> {
    List<BatchStatementDoc> findByExecutionIdOrderByCardNumAsc(String executionId);

    List<BatchStatementDoc> findByAcctIdOrderByGeneratedAtDesc(Long acctId);

    List<BatchStatementDoc> findByAcctIdAndExecutionIdOrderByCardNumAsc(Long acctId, String executionId);

    List<BatchStatementDoc> findAllByOrderByGeneratedAtDescCardNumAsc();
}

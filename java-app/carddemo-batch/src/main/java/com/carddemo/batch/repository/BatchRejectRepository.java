package com.carddemo.batch.repository;

import com.carddemo.batch.model.BatchRejectDoc;
import java.util.List;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface BatchRejectRepository extends MongoRepository<BatchRejectDoc, String> {
    List<BatchRejectDoc> findByExecutionId(String executionId);
}

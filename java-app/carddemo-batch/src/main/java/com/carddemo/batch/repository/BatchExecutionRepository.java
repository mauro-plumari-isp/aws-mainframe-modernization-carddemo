package com.carddemo.batch.repository;

import com.carddemo.batch.model.BatchExecutionDoc;
import java.util.List;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface BatchExecutionRepository extends MongoRepository<BatchExecutionDoc, String> {
    List<BatchExecutionDoc> findAllByOrderByStartTimeDesc();

    List<BatchExecutionDoc> findByJobNameOrderByStartTimeDesc(String jobName);
}

package com.carddemo.batch.repository;

import com.carddemo.batch.model.BatchReportDoc;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface BatchReportRepository extends MongoRepository<BatchReportDoc, String> {
}

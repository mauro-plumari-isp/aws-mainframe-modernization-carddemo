package com.carddemo.domain.repository;

import com.carddemo.domain.model.DisclosureGroup;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface DisclosureGroupRepository extends MongoRepository<DisclosureGroup, String> {
}

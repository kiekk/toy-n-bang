package com.nbang.nbangapi.infrastructure.snapshot

import com.nbang.nbangapi.domain.snapshot.SettlementSnapshot
import org.springframework.data.jpa.repository.JpaRepository

interface SettlementSnapshotJpaRepository : JpaRepository<SettlementSnapshot, Long> {
    fun findByCode(code: String): SettlementSnapshot?
}

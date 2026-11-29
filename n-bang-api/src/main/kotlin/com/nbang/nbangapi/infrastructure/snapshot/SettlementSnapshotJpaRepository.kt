package com.nbang.nbangapi.infrastructure.snapshot

import com.nbang.nbangapi.domain.snapshot.SettlementSnapshot
import org.springframework.data.jpa.repository.JpaRepository
import java.time.LocalDateTime

interface SettlementSnapshotJpaRepository : JpaRepository<SettlementSnapshot, Long> {
    fun findByCode(code: String): SettlementSnapshot?
    fun findAllByCreatedAtBefore(threshold: LocalDateTime): List<SettlementSnapshot>
}

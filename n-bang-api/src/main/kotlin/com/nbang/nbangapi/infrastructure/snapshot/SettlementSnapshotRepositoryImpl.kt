package com.nbang.nbangapi.infrastructure.snapshot

import com.nbang.nbangapi.domain.snapshot.SettlementSnapshot
import com.nbang.nbangapi.domain.snapshot.SettlementSnapshotRepository
import org.springframework.stereotype.Repository
import java.time.LocalDateTime

@Repository
class SettlementSnapshotRepositoryImpl(
    private val jpaRepository: SettlementSnapshotJpaRepository
) : SettlementSnapshotRepository {

    override fun save(snapshot: SettlementSnapshot): SettlementSnapshot {
        return jpaRepository.save(snapshot)
    }

    override fun findByCode(code: String): SettlementSnapshot? {
        return jpaRepository.findByCode(code)
    }

    override fun deleteCreatedBefore(threshold: LocalDateTime): Int {
        val expired = jpaRepository.findAllByCreatedAtBefore(threshold)
        jpaRepository.deleteAll(expired)
        return expired.size
    }
}

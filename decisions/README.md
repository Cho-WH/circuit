# 기술 결정 기록

ADR은 기술 선택의 배경, 결정, 결과를 기록한다.

## 상태

- `proposed`: 검토 중
- `accepted`: 채택된 기준. 구현 완료 여부는 [현재 현황](../docs/implementation/current-phase.md)에서 별도로 관리한다.
- `superseded`: 다른 ADR로 대체
- `rejected`: 채택하지 않음

## 목록

| ADR | 제목 | 상태 | 결정 시점 |
|---|---|---|---|
| ADR-001 | SVG 기반 2D 편집기 | accepted | 기준안 |
| ADR-002 | 상태 관리 방식 | accepted | 단계 2 |
| ADR-003 | 0 Ω 요소 처리 | accepted | 단계 1 |
| ADR-004 | 행렬 풀이 구현 | accepted | 단계 1 |
| ADR-005 | 공유 링크 형식 | proposed | 단계 6 전 |
| ADR-006 | Three.js 연동 방식 | accepted | 단계 3 전 |
| ADR-007 | 로컬 우선 저장 | accepted | 기준안 |
| ADR-008 | 단일 저장소와 모듈 경계 | accepted | 기준안 |
| ADR-009 | 자체 MNA 직류 엔진 | accepted | 기준안 |
| ADR-010 | 런타임 계약과 검증 | accepted | 단계 0 |
| ADR-011 | 등가저항의 포트와 외부 시험 전원 | accepted | 단계 4 구현 전 |
| [ADR-012](ADR-012-worksheet-presentation.md) | 출력 공통 표기와 독립 출력 | accepted | 단계 5 구현 전 |
| [ADR-013](ADR-013-wire-editing-ux.md) | 도선 삽입과 교차 연결의 명시적 편집 | accepted | MVP UX 개선 |
| [ADR-014](ADR-014-feedback-board.md) | 익명 후기 게시판과 백엔드 교체 경계 | accepted | MVP 이후 피드백 |
| [ADR-015](ADR-015-non-contact-measurement.md) | 비접촉 측정과 도선 전류 | accepted | 측정 UX 개선 |
| [ADR-016](ADR-016-local-wire-routing.md) | 국소적인 직각 도선 편집 | accepted | 도선 UX 개선 |
| [ADR-017](ADR-017-delete-components-keep-wiring.md) | 부품 삭제 시 도선 연결 유지 | accepted | 도선 UX 개선 |
| [ADR-018](ADR-018-junction-lifecycle.md) | 분기점의 국소 정리와 배선 시작 | accepted | 도선 UX 개선 |
| [ADR-019](ADR-019-quantity-input-and-display.md) | 수치 입력과 표시의 공통 모듈 | accepted | 숫자 표시 UX 개선 |
| [ADR-020](ADR-020-current-visualization.md) | 전류의 물리량과 표시용 움직임 분리 | accepted | 전류 시각화 개선 |
| [ADR-021](ADR-021-analysis-workspace.md) | 시각화와 측정의 분석 화면 통합 | accepted | 분석 UX 1차 통합 |
| [ADR-022](ADR-022-measurement-notebook.md) | 비교를 위한 측정표와 별도 로컬 기록 | accepted | 측정 기록 UX 개선 |
| [ADR-023](ADR-023-live-parameters.md) | 가변저항 조절과 연속 갱신 | accepted | 가변저항 학습 조작 |
| [ADR-024](ADR-024-exact-dc-arithmetic.md) | 선형 직류 회로의 정확 유리수 연산 | accepted | 당시 정확 연산·회로 v5·비용 검증 완료, 예산 초과 정책은 ADR-025 |
| [ADR-025](ADR-025-bounded-approximate-dc.md) | 계산 예산을 넘는 직류 회로의 명시적 근사 해석 | accepted | 당시 계산 예산·근사·품질 전달·기록 v4 구현 |
| [ADR-026](ADR-026-diode-boundary-analysis.md) | 다이오드·작동 경계와 분석 세션의 과부하·파손 표현 | accepted | 2026-10-05 D0~D4 구현, 현재 회로 v6·기록 v5. dev 개발판 대상 |
| [ADR-027](ADR-027-release-channels.md) | 안정판·개발판 배포와 브라우저 저장 분리 | accepted | main/dev 상시 운영 |
| [ADR-028](ADR-028-diode-kinds.md) | 신호용·대전류용 다이오드 선택 | accepted | 두 프로필과 기존 편집 UI 재사용 |
| [ADR-029](ADR-029-changeover-switch.md) | 전환 스위치와 브릿지 정류 예제 | accepted | 기존 스위치 변형·세 단자·극성 선택 |
| [ADR-030](ADR-030-diode-equilibrium.md) | 차단 전류 0 A를 유지하는 다이오드 평형 선택 | accepted | 정확한 평형·측정·시각화 공통 결과 |
| [ADR-031](ADR-031-reference-editing.md) | 자동 0 V 기준과 접지 기호 편집 | accepted | 기준 유지·삭제 시 자동 복귀·배선을 움직이지 않는 드래그 |
| [ADR-032](ADR-032-selection-copy.md) | 영역 선택과 위치 지정 복사 | accepted | 상단 복사·터치 고정 미리보기·공통 삽입·묶음 겹침 거부 |
| [ADR-033](ADR-033-independent-references.md) | 독립 회로별 전위 기준 | accepted | 회로별 0 V·기준 간 전압 비교 차단·연결/분리 재계산 |
| [ADR-034](ADR-034-component-names.md) | 부품 이름의 공통 자동 생성 | accepted | ID와 이름 분리·접두어별 빈 번호·새 배치와 복사 공통 규칙 |
| [ADR-035](ADR-035-inline-meter-readouts.md) | 회로 위 계기값의 독립적인 펼침·축소 | accepted | 기존 LCD 공유·여러 계기 실시간 표시·2D/3D 위치 추적 |
| [ADR-036](ADR-036-free-wire-ends.md) | 빈 공간 배선 시작·열린 끝 확정과 전압계 삽입 | accepted | 기존 노드·배선 명령의 원자적 재사용·측정 모델 유지 |
| [ADR-037](ADR-037-manual-ground-display.md) | 수동 접지만 표시 | accepted | 자동 기호·하단 설명·삭제 안내 제거, 계산 규칙 유지 |
| [ADR-038](ADR-038-adjustable-dc-source.md) | 전지와 조절 가능한 직류 전원 | accepted | 전압원 모델·가변저항 조절 UI 공유 |
| [ADR-039](ADR-039-circuit-recovery.md) | 읽지 못한 회로의 보호와 복원 | accepted | 원본 보관·세 선택지·명시적 v5 변환 |
| [ADR-040](ADR-040-output-alignment.md) | 출력 표기 정렬과 파생 배치 정보 | accepted | 사용자 UX 네 항목 확정, 공통 기하·스냅·선택 정렬의 구현 전 설계 |
| [ADR-041](ADR-041-linear-rc-transient.md) | 선형 RC 관찰과 최종 평형 전환 | accepted | 사용자 물리·UX 결정, C0~C4 구현·검증. C5 기술 확인, dev 배포 승인. 실제 기기·수업 사용자 수용은 후속 |
| [ADR-042](ADR-042-rc-contracts-storage.md) | C1 축전기 공개 계약과 저장 버전 | accepted | 회로 v7·기록 v6, RC 품질·시간 출처, 회로 v5/v6 복원·기록 v5 원본 보존 변환 |
| [ADR-043](ADR-043-rc-product-engine.md) | C2 순수 RC 엔진과 도선 질의 | accepted | 제품 컴파일 연결·정확 평형 승계·도선 KCL·인증 오차와 계산 예산 |
| [ADR-044](ADR-044-rc-playback-session.md) | C3 RC 재생·조작·초기화 세션 | accepted | 원자적 후보 확정·명령 잠금·시계·평형 승계·진입 스냅샷 복원 |
| [ADR-045](ADR-045-rc-observation-output.md) | RC 공통 관찰과 축전기 입력·출력 | accepted | 동일 프레임의 측정·2D/3D·기록, 판 기호·초기 조건 출력, C4 검토·C5 확인 경계 |
| [ADR-046](ADR-046-platform-independent-motion.md) | 플랫폼 설정과 무관한 학습 동작과 화면 전환 | accepted | 주요 기능·일반 UI의 동작 줄이기 분기 제거, 명시적 재생 제어·수명 관리 유지 |
| [ADR-047](ADR-047-ohms-law-activity.md) | 옴의 법칙 자체 활동과 활동 저장 v1 | accepted | 독립 실행·편집 권한·측정 쌍·정리 조건·결과 근거 |
| [ADR-048](ADR-048-eyemeet-materials.md) | 눈맞춤 교실용 실험 링크와 교사용 시트 | accepted | 개정판 실험 진입·교사용 XLSX·동일 탭 재개 |

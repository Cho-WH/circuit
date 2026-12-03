# 문서 색인

## 목적에 따라 시작하기

- [앱 소개](../README.md): 주요 기능, 실제 화면, 바로 사용하기
- [사용 설명서](ux/quick-start.md): 첫 회로부터 편집·분석·측정·출력·저장까지
- [개발자 안내](development/README.md): 로컬 실행, 코드 구조, 검증과 기여 절차

## 개발·설계 문서

- [현재 작업 현황](implementation/current-phase.md): 현재 구현·미완료 범위와 커밋·배포 상태
- [작업 추적](implementation/mvp-tracker.md): 최근 변경과 주요 완료 결과
- [실험 활동과 눈맞춤 호환 기획](implementation/eyemeet-integration.md) — 자체 예측·실험·결과 확인과 후속 눈맞춤 교사 진행, 구현 범위와 개발 순서
- [실험 활동 기술 설계](architecture/activity-learning.md) · [활동 UI 구성](ux/activity-workspace.md) — 소스 기반 재사용 범위, 슬롯 조립·탐침/센서 기록·과부하·활동 저장과 화면 구성 (proposed)
- [요구사항](../requirements/requirements.yaml) · [스키마](../schemas/) · [기술 결정 색인](../decisions/README.md): 규범과 계약

## 다이오드 확장 — D0~D4 구현

선형 직류와 다이오드 구간선형 모델, 회로 v6·측정 기록 v5를 지원한다. 이전 형식은 변환 없이 거부한다. 교육용 프로필은 실물 정격이 아니며, 열 축적·파손 후 연쇄 고장은 제외한다. 교실·실기기·보조기술 검증은 [남은 작업](implementation/follow-up.md)을, 게시 상태는 [Pages 실행 기록](https://github.com/Cho-WH/circuit/actions/workflows/deploy-pages.yml)을 따른다.

- [기획과 구현 순서](implementation/diode-mvp.md): 목표 경험, 범위, 기존 모듈 연결, 단계별 종료 조건
- [ADR-026](../decisions/ADR-026-diode-boundary-analysis.md): 채택한 설계와 기존 규범의 관계
- [다이오드 DC 모델](physics/diode-dc-model.md): 정확한 0.7 V, 상태·해 집합, 유한 부품 모델, 계산 예산
- [작동 경계](physics/circuit-operating-boundaries.md): 프로필, 정상·노랑·빨강, 모델 선택과 기록
- [다이오드 종류 선택](ux/diode-kinds.md): 신호용·대전류용 특성과 기존 편집 UI
- [분석 UX](ux/diode-analysis.md): 만들기 경고, 분석 확정, 가변저항 트리거, 과부하·파손·수정 복귀
- [설명 물음표](ux/operating-help.md): H01~H07 학생용 문구, 등장 조건·예외, 2D/3D 배치와 모듈 경계 — accepted, 로컬 구현 완료
- [수용 사례](testing/diode-cases.md): 시험 회로, 경계 포함 관계, 표시·세션 회귀 기준
- [참고 조사](research/diode-engines.md): 오픈소스와 부품 자료, 채택 근거와 적용 한계

## 제품

- [`product/brief.md`](product/brief.md): 제품 정의, 사용자, 원칙, 성공 지표
- [`product/scope.md`](product/scope.md): MVP 포함 범위와 비목표

## 사용자 경험

- [남은 작업과 검증](implementation/follow-up.md): 활동·공유·교실 알파, 유보한 UX 후보와 미검증 범위

- [`ux/quick-start.md`](ux/quick-start.md): 실행, 편집, 전위·측정, 저장과 단축키
- [`ux/overview.md`](ux/overview.md): 화면 모드와 반응형 구조
- [`ux/selection-copy.md`](ux/selection-copy.md): 영역 선택, 마우스·터치 복사 배치와 예외
- [`ux/interactions.md`](ux/interactions.md): 부품 배치, 배선, 값 수정, 오류 피드백
- [`ux/workflows.md`](ux/workflows.md): 현재 교사·학생 흐름과 후속 활동 배포 구분

## 물리 규약

- [`physics/ideal-dc-model.md`](physics/ideal-dc-model.md): MVP의 이상적 직류 모델
- [`physics/potential-visualization.md`](physics/potential-visualization.md): 전위 숫자·색상·높이 규칙
- [`physics/measurement-and-display.md`](physics/measurement-and-display.md): 측정기와 수치 표시 규칙

## 기술 구조

- [`architecture/overview.md`](architecture/overview.md): 전체 계층과 의존 방향
- [`architecture/domain-model.md`](architecture/domain-model.md): 저장 상태, 계산 상태, 핵심 개체
- [`architecture/modules.md`](architecture/modules.md): 모듈 책임과 공개 인터페이스
- [`architecture/data-flow.md`](architecture/data-flow.md): 편집부터 계산·표시·저장까지의 흐름
- [`architecture/extension-points.md`](architecture/extension-points.md): 부품·엔진·출력 확장 경계
- [`architecture/persistence-and-sharing.md`](architecture/persistence-and-sharing.md): 자동 저장, 현재 파일 형식 검증, 후속 공유

- [`architecture/feedback.md`](architecture/feedback.md): Firebase 후기 게시판의 데이터·권한·운영 구조
- [ADR-012](../decisions/ADR-012-worksheet-presentation.md): 출력 표기 속성과 출력 계약
- [ADR-013](../decisions/ADR-013-wire-editing-ux.md): 삽입·분기·교차와 문맥 배선
- [ADR-014](../decisions/ADR-014-feedback-board.md): 후기 저장·공개·삭제 정책

## 구현·검증

- [`implementation/phases.md`](implementation/phases.md): 단계 0~7의 산출물과 종료 조건
- [`implementation/current-phase.md`](implementation/current-phase.md): 현재 구현 범위·게시 상태·남은 작업
- [`implementation/mvp-tracker.md`](implementation/mvp-tracker.md): 주요 완료 결과와 최근 변경의 근거
- [`implementation/firebase-setup.md`](implementation/firebase-setup.md): Firebase와 공개 사이트 설정·검증 기록
- [`implementation/definition-of-done.md`](implementation/definition-of-done.md): 공통 완료 조건
- [`testing/mvp-coverage.md`](testing/mvp-coverage.md): 요구사항별 회귀 근거·확인된 실행·남은 한계
- [`testing/strategy.md`](testing/strategy.md): 테스트 층과 물리 불변식
- [`testing/fixtures.md`](testing/fixtures.md): FIX-01~FIX-10의 목적
- [`testing/usability.md`](testing/usability.md): 교사·학생 사용성 과제

## 운영

- [`operations/development-workflow.md`](operations/development-workflow.md): Git, 이슈, PR, 문서 변경 규칙
- [`operations/risks.md`](operations/risks.md): 주요 위험과 완화책
- [`glossary.md`](glossary.md): 개발·물리 용어

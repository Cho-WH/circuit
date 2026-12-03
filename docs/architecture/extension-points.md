# 확장 경계

## 부품 확장

현재는 `componentDefinitions`의 표시 정보, `createComponent`의 기본값·단자, `symbolMarkup`의 공통 기호, connectivity·simulation의 전기 모델 분기를 사용한다. 여섯 부품에 대한 명시적 구현이며 범용 등록 프레임워크는 없다.

아래는 새 전기 모델과 두 번째 구현이 필요해질 때의 분리 방향이다. 현재 존재하는 타입·등록 API로 해석하지 않는다. 새 부품은 다음 책임을 구분한다.

| 정의 | 역할 |
|---|---|
| `ComponentDefinition` | 이름, 기본값, 단자 수, 편집 가능한 속성 |
| `SymbolDefinition` | SVG 경로, 라벨 위치, 선택 영역, 회전 규칙 |
| `ElectricalModel` | 해석기에 전달할 전기 요소 |
| `InspectorSchema` | 속성 패널의 입력 필드 |
| `ExportStyle` | 인쇄용 선 굵기, 글자, 흑백 규칙 |

예시:

```ts
interface ComponentDefinition<TProps> {
  type: string;
  createDefault(): TProps;
  terminals: TerminalTemplate[];
  symbol: SymbolDefinition<TProps>;
  electrical: ElectricalModelFactory<TProps>;
  inspector: InspectorSchema<TProps>;
  exportStyle: ExportStyle<TProps>;
}
```

새 요소의 기호를 등록할 때에는 대상 학년의 한국 교과서·공공 교육 자료를 확인하고 주로 사용하는 표기와 선택 근거를 기록한다. 저항의 기본 표기는 지그재그다. `symbolMarkup`의 공통 기호를 라이브러리·편집기·출력기에 적용한다. 자세한 정책은 [UX 개요](../ux/overview.md)를 따른다.

현재 가변저항은 공통 부품 정의에서 이름·기호를 제공하고 저항의 두 단자 전기 모델을 공유한다. 파일 호환용 타입 `resistive-load`와 `resistanceOhm` 속성은 유지한다. 이후 새 전기 모델을 도입할 때도 편집기·해석기·출력기의 경계를 지킨다.

분석 중 조절 가능한 부품에 공통 안내를 연결하려면 `componentDefinitions.hint`를 `analysis-control`로 등록한다. 부품 목록이 배치 버튼과 분리된 물음표를 표시하고 같은 `ControlHintDialog`를 연다. 안내 창은 빠른 시작과 `GuideDialog`를 공유하며, 예시 그림도 공통 부품 기호를 사용한다.

## 계산 엔진 확장

전류·소자 상태의 표시 확장은 [ADR-020](../../decisions/ADR-020-current-visualization.md)을 따른다. 새 소자는 `hasCurrentBridge`의 명시적 표시 정책을 정의해야 한다. 축전기·다이오드에 저항의 연속 경로를 자동 적용하지 않는다. 과도 해석의 전류·전압·축적 전하는 같은 물리 시각의 결과이며 표시용 애니메이션에서 적분하지 않는다. 현재 구현에는 과도 엔진이나 미지원 소자 타입을 미리 추가하지 않는다.

UI는 `SimulationEngine`만 사용한다.

```ts
interface SimulationEngine {
  solve(
    circuit: CompiledCircuit,
    options: SolveOptions
  ): SimulationResult;
}
```

후속 엔진은 같은 결과 구조를 반환해야 한다. 엔진별 추가 결과는 공통 결과를 깨지 않는 선택적 확장으로 둔다.

## 부품 이름 확장

새 부품의 `componentDefinitions.short`에 문자 접두어를 등록하면 공통 배치·복사 경로의 `createComponentLabelAllocator`가 같은 이름 규칙을 적용한다. 같은 접두어는 번호를 공유하므로 종류를 구별하려면 다른 접두어를 사용한다. 이름 번호를 ID·전역 카운터에서 만들거나 부품별 정규식 분기를 추가하지 않는다. 실제 배치는 `createComponent`의 label 인자에 생성된 이름을 전달한다. 기본 드래그 드롭의 허용 종류도 별도 목록 없이 같은 부품 정의를 참조한다. 기존 문서 이름은 그대로 읽는다. [ADR-034](../../decisions/ADR-034-component-names.md)

## 출력 확장

`Exporter<TOptions>`는 같은 `CircuitDocument`와 기호 정의를 사용한다.

- SVG는 벡터 기호와 텍스트를 유지한다.
- PNG는 SVG를 지정 배율 또는 DPI로 래스터화한다.
- 클립보드 출력은 PNG를 기본으로 하고 실패 시 파일 저장으로 대체한다.
- PDF는 후속 `Exporter`로 추가할 수 있다.

## 저장 형식 확장

스키마 변경은 다음 조건을 갖는다.

1. 문서 `version`을 올린다. 기존 문서의 의미를 유지하는 선택적 확장을 같은 버전에 추가할 때는 지원 범위와 이전 앱의 거부 동작을 ADR에 명시한다([직류 전원 확장](../../decisions/ADR-038-adjustable-dc-source.md)).
2. 현재 지원 버전을 명시한다. 이전 형식의 변환·호환은 제공하지 않는다.
3. 원본 입력을 직접 수정하지 않는다.
4. 현재 fixture의 왕복과 지원 밖 입력의 거부를 확인한다.
5. 공개 인터페이스 변경 시 ADR을 작성한다.

## 활동 확장

일반 문서의 editor는 document.activity.allowedCommands를 검사한다. 내장 옴의 법칙 활동은 [ADR-047](../../decisions/ADR-047-ohms-law-activity.md)의 별도 EditPolicy로 명령 묶음과 복원될 문서도 검사한다. 아래 ActivityPolicy는 향후 확장 예시다.

```ts
interface ActivityPolicy {
  canExecute(
    command: Command,
    context: ActivityContext
  ): PolicyDecision;
}
```

## 과도하게 일반화하지 않는 항목

MVP에서는 다음을 만들지 않는다.

- 외부 플러그인 설치 시스템
- 모든 수학 연산을 감싸는 별도 프레임워크
- 존재하지 않는 서버 API 계층
- 복잡한 사용자·조직·권한 체계
- 화면마다 다른 출력 상태 구조

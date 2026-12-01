import {scenariosIndex} from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import {ScenarioMetadata} from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import {WarTableC1_StartingView} from "./WarTableC1_StartingView"
import {WarTableC2_ClueHiddenAndRevealed} from "./WarTableC2_ClueHiddenAndRevealed"
import {WarTableC3_PinchLocksAndAdvances} from "./WarTableC3_PinchLocksAndAdvances"
import {WarTableC4_AccuseMeeraLoses} from "./WarTableC4_AccuseMeeraLoses"
import {WarTableC4_AccuseRaoWins} from "./WarTableC4_AccuseRaoWins"
import {WarTableC5_ThreePlaythroughs} from "./WarTableC5_ThreePlaythroughs"
import {WarTableC6_ChooseFromLeft} from "./WarTableC6_ChooseFromLeft"
import {WarTableC6_ChooseFromRight} from "./WarTableC6_ChooseFromRight"
import {WarTableC6_ChooseFromStart} from "./WarTableC6_ChooseFromStart"
import {WarTableC7_BridgeCollapse} from "./WarTableC7_BridgeCollapse"
import {WarTableC8_StartAndNext} from "./WarTableC8_StartAndNext"
import {WarTableC9_EvidenceAndRoutes} from "./WarTableC9_EvidenceAndRoutes"

// WarTableProbeTMP is deliberately not registered: it was running when Lens Studio crashed.
@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    {id: "WarTableC1_StartingView", typename: WarTableC1_StartingView.getTypeName()},
    {id: "WarTableC2_ClueHiddenAndRevealed", typename: WarTableC2_ClueHiddenAndRevealed.getTypeName()},
    {id: "WarTableC3_PinchLocksAndAdvances", typename: WarTableC3_PinchLocksAndAdvances.getTypeName()},
    {id: "WarTableC4_AccuseRaoWins", typename: WarTableC4_AccuseRaoWins.getTypeName()},
    {id: "WarTableC4_AccuseMeeraLoses", typename: WarTableC4_AccuseMeeraLoses.getTypeName()},
    {id: "WarTableC5_ThreePlaythroughs", typename: WarTableC5_ThreePlaythroughs.getTypeName()},
    {id: "WarTableC6_ChooseFromStart", typename: WarTableC6_ChooseFromStart.getTypeName()},
    {id: "WarTableC6_ChooseFromLeft", typename: WarTableC6_ChooseFromLeft.getTypeName()},
    {id: "WarTableC6_ChooseFromRight", typename: WarTableC6_ChooseFromRight.getTypeName()},
    {id: "WarTableC7_BridgeCollapse", typename: WarTableC7_BridgeCollapse.getTypeName()},
    {id: "WarTableC8_StartAndNext", typename: WarTableC8_StartAndNext.getTypeName()},
    {id: "WarTableC9_EvidenceAndRoutes", typename: WarTableC9_EvidenceAndRoutes.getTypeName()}
  ]
}

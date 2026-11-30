import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {Checks} from "./WarTableChecks"
import {playFrom} from "./WarTableSideGame"

@component
export class WarTableC6_ChooseFromRight extends Scenario {
  async run(): Promise<void> {
    const checks = new Checks("C6Right")
    await checks.run(() => playFrom(this, checks, "right 30 cm", 30, ["rao", "rao", "rao"], "rao"))
  }
}

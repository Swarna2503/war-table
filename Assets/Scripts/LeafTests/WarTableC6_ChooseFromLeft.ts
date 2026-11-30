import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {Checks} from "./WarTableChecks"
import {playFrom} from "./WarTableSideGame"

@component
export class WarTableC6_ChooseFromLeft extends Scenario {
  async run(): Promise<void> {
    const checks = new Checks("C6Left")
    await checks.run(() => playFrom(this, checks, "left 30 cm", -30, ["meera", "rao", "meera"], "meera"))
  }
}

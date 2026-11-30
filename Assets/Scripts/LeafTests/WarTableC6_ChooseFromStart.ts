import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {Checks} from "./WarTableChecks"
import {playFrom} from "./WarTableSideGame"

@component
export class WarTableC6_ChooseFromStart extends Scenario {
  async run(): Promise<void> {
    const checks = new Checks("C6Start")
    await checks.run(() => playFrom(this, checks, "start", 0, ["rao", "meera", "rao"], "rao"))
  }
}

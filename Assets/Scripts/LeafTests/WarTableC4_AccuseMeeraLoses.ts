import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {accuse} from "./WarTableAccusation"
import {Checks} from "./WarTableChecks"

@component
export class WarTableC4_AccuseMeeraLoses extends Scenario {
  async run(): Promise<void> {
    const checks = new Checks("C4b")
    await checks.run(() => accuse(this, checks, "meera", "right"))
  }
}

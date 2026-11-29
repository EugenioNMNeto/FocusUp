"use client";
import { useActionState } from "react";
import { startSession } from "@/app/(app)/estudo/actions";
import type { PlanBlock } from "@/domain/study-engine";
import { SaveButton } from "./setup-fields";
import type { CircuitState } from "@/domain/study-loop";
export function StartNextSession({ block, sessionId, requestId, circuit }: { block: PlanBlock; sessionId: string; requestId: string; circuit?: CircuitState }) {
  const [state, action, pending] = useActionState(startSession, {});
  return <form action={action} className="space-y-3">
    {circuit && <><input type="hidden" name="circuit" value="true" /><input type="hidden" name="circuit_version" value={circuit.version} /><input type="hidden" name="circuit_round" value={circuit.round} /><input type="hidden" name="circuit_position" value={circuit.position} /></>}
    <input type="hidden" name="session_id" value={sessionId} /><input type="hidden" name="request_id" value={requestId} />
    <input type="hidden" name="topic_id" value={block.candidate.topicId} /><input type="hidden" name="material_id" value={block.candidate.materialId} />
    <input type="hidden" name="kind" value={block.kind} /><input type="hidden" name="minutes" value={block.seconds / 60} />
    <SaveButton pending={pending} state={state} label="Iniciar Pomodoro" />
  </form>;
}

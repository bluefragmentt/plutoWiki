type LeaveGuard = () => boolean;

let guard: LeaveGuard | null = null;

/** The page editor registers a check while it has unsaved edits. */
export function setLeaveGuard(next: LeaveGuard | null): void {
  guard = next;
}

/** Ask the active editor whether navigation may continue. */
export function confirmLeave(): boolean {
  return guard ? guard() : true;
}

function allocationForId(allocations, allocationId) {
  if (!allocationId) return null;
  return allocations.find((item) => item?.id === allocationId) || null;
}

export function allocationDialogSeed({ allocations = [], allocationId = null, minutesToHours = (value) => value } = {}) {
  const rows = Array.isArray(allocations) ? allocations : [];
  const allocation = allocationForId(rows, allocationId);
  const editing = Boolean(allocation);
  const editableRows = editing ? rows : [];
  const automatic = editableRows.length > 0 && editableRows.every((item) => item.allocation_method === "automatic");

  return {
    mode: editing ? "edit" : "create",
    allocation,
    editingAllocationId: allocation?.id || null,
    selectedProjectIds: editableRows.map((item) => item.project_id),
    manualHours: editableRows.map((item) => [item.project_id, minutesToHours(item.duration_minutes)]),
    method: automatic || !editableRows.length ? "automatic" : "hours",
    note: allocation?.note || "",
    title: editing ? "Modifica attività" : "Registra attività"
  };
}

export function mergeCreatedAllocations(existingAllocations = [], createdAllocations = []) {
  const merged = new Map();
  for (const allocation of existingAllocations) merged.set(allocation.project_id, allocation);
  for (const allocation of createdAllocations) merged.set(allocation.project_id, allocation);
  return [...merged.values()];
}

import { buildProject } from './designer/model.js';
import { reviewCutList } from './cut-list.js';
import { costJob, purchaseCost } from './ops-model.js';
import { workspacePriceCurrency } from './ops-currency.js';
import { optimize } from './optimizer.js';

export const estimateSource = (project) => project.costSource || (project.modules?.length ? 'combined' : 'plan');

export function estimateInputs(project, { source = estimateSource(project), design, moduleId } = {}) {
  if (source === 'plan') return { parts: project.parts ?? [], hardware: [], bought: [] };
  design ??= buildProject(project);
  const inScope = (row) => !moduleId || row.moduleId === moduleId || row.moduleIds?.includes(moduleId);
  return {
    parts: reviewCutList(project, design).rows.filter((row) => (source !== 'design' || row.moduleId) && inScope(row)),
    hardware: design.hardware.filter(inScope),
    bought: design.bought.filter(inScope),
  };
}

export function estimateCost(project, inputs, workspace = {}, basis) {
  const stock = (workspace.stock ?? []).filter((row) => row.sourceProjectId !== project.id);
  const cost = costJob({
    ...inputs,
    stock,
    catalog: workspace.catalog,
    terms: { ...workspace.terms, currency: workspacePriceCurrency(workspace) },
    settings: project.settings,
  });
  if (basis !== 'stock') return cost;
  return purchaseCost(cost, optimize(inputs.parts, project.settings, stock), stock);
}

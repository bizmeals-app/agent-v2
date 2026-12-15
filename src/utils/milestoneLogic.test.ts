import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultMilestonesForProject,
  formatShortTimelineDate,
  getNextMilestoneStatus,
  isMilestoneOverdue,
  sortMilestonesChronologically,
  summarizeMilestones,
  validateMilestoneInput,
} from './milestoneLogic';
import { ProjectMilestone } from '../types';

test('sortMilestonesChronologically orders by dueDate ascending and handles invalid dates last', () => {
  const input: ProjectMilestone[] = [
    { id: 'm3', title: 'Handover', dueDate: '2026-12-22', status: 'upcoming' },
    { id: 'm4', title: 'Unscheduled', dueDate: '', status: 'upcoming' },
    { id: 'm1', title: 'Kickoff', dueDate: '2026-12-05', status: 'completed' },
    { id: 'm2', title: 'Audit', dueDate: '2026-12-14', status: 'in_progress' },
  ];
  const sorted = sortMilestonesChronologically(input);
  assert.deepEqual(
    sorted.map((m) => m.id),
    ['m1', 'm2', 'm3', 'm4']
  );
});

test('isMilestoneOverdue flags past open milestones but never completed milestones', () => {
  assert.equal(
    isMilestoneOverdue(
      { id: '1', title: 'Site Audit', dueDate: '2026-12-10', status: 'in_progress' },
      '2026-12-15'
    ),
    true
  );
  assert.equal(
    isMilestoneOverdue(
      { id: '2', title: 'Completed Kickoff', dueDate: '2026-12-02', status: 'completed' },
      '2026-12-15'
    ),
    false
  );
  assert.equal(
    isMilestoneOverdue(
      { id: '3', title: 'Future Handover', dueDate: '2026-12-22', status: 'upcoming' },
      '2026-12-15'
    ),
    false
  );
});

test('getNextMilestoneStatus cycles statuses cleanly', () => {
  assert.equal(getNextMilestoneStatus('upcoming'), 'in_progress');
  assert.equal(getNextMilestoneStatus('in_progress'), 'completed');
  assert.equal(getNextMilestoneStatus('at_risk'), 'completed');
  assert.equal(getNextMilestoneStatus('completed'), 'upcoming');
});

test('summarizeMilestones computes counts, completion percentage, overdue count, and next milestone', () => {
  const milestones: ProjectMilestone[] = [
    { id: 'm1', title: 'Kickoff', dueDate: '2026-12-01', status: 'completed' },
    { id: 'm2', title: 'Install Phase 1', dueDate: '2026-12-10', status: 'in_progress' },
    { id: 'm3', title: 'Safety Audit', dueDate: '2026-12-18', status: 'at_risk' },
    { id: 'm4', title: 'Final Sign-Off', dueDate: '2026-12-22', status: 'upcoming' },
  ];
  const summary = summarizeMilestones(milestones, '2026-12-15');
  assert.equal(summary.total, 4);
  assert.equal(summary.completed, 1);
  assert.equal(summary.inProgress, 1);
  assert.equal(summary.atRisk, 1);
  assert.equal(summary.upcoming, 1);
  assert.equal(summary.overdue, 1);
  assert.equal(summary.completionPct, 25);
  assert.equal(summary.nextMilestone?.id, 'm2');
});

test('validateMilestoneInput rejects blank titles and malformed dates', () => {
  assert.equal(validateMilestoneInput({ title: ' ', dueDate: '2026-12-20' }).ok, false);
  assert.equal(validateMilestoneInput({ title: 'A', dueDate: '2026-12-20' }).ok, false);
  assert.equal(validateMilestoneInput({ title: 'Valid Title', dueDate: '2026-02-30' }).ok, false);
  assert.equal(validateMilestoneInput({ title: 'Valid Title', dueDate: '2026-12-20' }).ok, true);
});

test('buildDefaultMilestonesForProject creates 3 chronological milestones ending on deadline', () => {
  const starter = buildDefaultMilestonesForProject('2026-12-22', 'Rahul Verma');
  assert.equal(starter.length, 3);
  assert.equal(starter[0].dueDate, '2026-12-08');
  assert.equal(starter[1].dueDate, '2026-12-16');
  assert.equal(starter[2].dueDate, '2026-12-22');
  assert.equal(formatShortTimelineDate('2026-12-22'), 'Dec 22, 2026');
});

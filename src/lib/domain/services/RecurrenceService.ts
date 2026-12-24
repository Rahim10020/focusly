/**
 * @fileoverview Service for managing recurring tasks.
 * Generates next occurrences based on recurrence patterns.
 */

import {
    addDays,
    addMonths,
    addWeeks,
    differenceInCalendarDays,
    differenceInCalendarWeeks,
    endOfDay,
} from 'date-fns';
import { Task } from '@/types';
import { createId } from '@/lib/utils/id';
import { DateTimeService } from './DateTimeService';

/** Garde-fou : une tâche quotidienne oubliée pendant dix ans */
const MAX_STEPS = 3650;

export class RecurrenceService {
    /**
     * Construit la prochaine occurrence d'une tâche récurrente que l'on vient
     * de valider. La date obtenue est toujours après aujourd'hui, même si la
     * tâche était en retard.
     * @returns La nouvelle tâche, ou null si la récurrence est terminée
     */
    static generateNextOccurrence(task: Task, now: Date = new Date()): Task | null {
        if (!task.isRecurring) return null;

        const baseDate = new Date(task.dueDate || task.startDate || now);
        const today = endOfDay(now);
        let step = 1;
        let nextDate = this.getOccurrenceDate(task, baseDate, step);
        while (nextDate <= today && step < MAX_STEPS) {
            step++;
            nextDate = this.getOccurrenceDate(task, baseDate, step);
        }

        const lastDay = DateTimeService.parseDateInput(task.recurrenceEndDate, 'end');
        if (nextDate <= today || (lastDay && nextDate.getTime() > lastDay)) return null;

        const createdAt = Date.now();
        const daysAhead = differenceInCalendarDays(nextDate, baseDate);
        return {
            ...task,
            id: createId(),
            completed: false,
            completedAt: undefined,
            failedAt: undefined,
            status: 'todo',
            createdAt,
            pomodoroCount: 0,
            version: undefined,
            // Le début garde le même écart avec l'échéance
            startDate: task.startDate
                ? addDays(new Date(task.startDate), daysAhead).getTime()
                : undefined,
            // Sans aucune date, l'échéance porte la répétition
            dueDate: task.dueDate || !task.startDate
                ? endOfDay(nextDate).getTime()
                : undefined,
            subTasks: (task.subTasks || []).map((subTask, index) => ({
                id: createId(),
                title: subTask.title,
                completed: false,
                createdAt: createdAt + index,
            })),
            parentRecurringTaskId: task.id,
        };
    }

    /**
     * Date de la n-ième répétition après la date de base.
     */
    private static getOccurrenceDate(task: Task, baseDate: Date, step: number): Date {
        const amount = step * (task.recurrenceInterval || 1);

        switch (task.recurrencePattern) {
            case 'weekly':
                return addWeeks(baseDate, amount);
            case 'monthly':
                // Calculé depuis la base : le 31 revient au 31 dès que le mois le permet
                return addMonths(baseDate, amount);
            case 'custom': {
                const days = task.recurrenceDaysOfWeek || [];
                if (days.length === 0) return addDays(baseDate, step);
                // « Toutes les 2 semaines » : seules les semaines paires comptent
                const interval = task.recurrenceInterval || 1;
                let date = baseDate;
                for (let found = 0; found < step; ) {
                    date = addDays(date, 1);
                    const week = differenceInCalendarWeeks(date, baseDate);
                    if (week % interval === 0 && days.includes(date.getDay())) found++;
                }
                return date;
            }
            default:
                return addDays(baseDate, amount);
        }
    }

    /**
     * Calcule le libellé de récurrence pour l'affichage
     * @param task - The task with recurrence settings
     * @returns Human-readable recurrence description
     */
    static getRecurrenceLabel(task: Task): string | null {
        if (!task.isRecurring) return null;

        const interval = task.recurrenceInterval || 1;
        const pattern = task.recurrencePattern || 'daily';

        const labels: Record<string, string> = {
            daily: interval === 1 ? 'Daily' : `Every ${interval} days`,
            weekly: interval === 1 ? 'Weekly' : `Every ${interval} weeks`,
            monthly: interval === 1 ? 'Monthly' : `Every ${interval} months`,
            custom: 'Custom schedule',
        };

        return labels[pattern] || null;
    }
}

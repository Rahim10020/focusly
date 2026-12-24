/**
 * @fileoverview Calendar integration utilities for exporting tasks to iCalendar format.
 * Provides functions to export tasks as .ics files for import into calendar applications.
 * @module lib/utils/calendarIntegration
 */

import { createEvents, DateArray, EventAttributes } from 'ics';
import { Task } from '@/types';
import { addDays, addMinutes, format, set } from 'date-fns';

/** Without a time, a task goes at 9 AM; without a length, it lasts one hour */
const DEFAULT_START_TIME = '09:00';
const DEFAULT_DURATION_MINUTES = 60;

const atTime = (date: Date, time: string): Date => {
    const [hours, minutes] = time.split(':').map(Number);
    return set(date, { hours, minutes, seconds: 0, milliseconds: 0 });
};

const toDateArray = (date: Date): DateArray => [
    date.getFullYear(),
    date.getMonth() + 1,
    date.getDate(),
    date.getHours(),
    date.getMinutes(),
];

/**
 * When a task starts and ends. A slot such as 22:00 to 01:00 ends the next day.
 */
const getEventTimes = (task: Task): { start: DateArray; end: DateArray } => {
    const day = new Date(task.startDate || task.dueDate!);
    const start = atTime(day, task.startTime || DEFAULT_START_TIME);
    let end = addMinutes(start, task.estimatedDuration || DEFAULT_DURATION_MINUTES);
    if (task.endTime) {
        end = atTime(day, task.endTime);
        if (end <= start) end = addDays(end, 1);
    }
    return { start: toDateArray(start), end: toDateArray(end) };
};

const canBeExported = (task: Task): boolean =>
    Boolean(task.startDate || task.dueDate) && task.status !== 'cancelled';

/**
 * Exports multiple tasks to an ICS file and triggers download.
 * Creates calendar events with proper start/end times, descriptions, and alarms.
 * High priority tasks automatically get a 1-hour reminder alarm.
 *
 * @param {Task[]} tasks - Array of tasks to export
 * @returns {void}
 *
 * @example
 * exportTasksToICS(tasks); // Downloads focusly-tasks-2024-01-15.ics
 */
export const exportTasksToICS = (tasks: Task[]) => {
    const events: EventAttributes[] = tasks
        .filter(canBeExported)
        .map(task => {
            const event: EventAttributes = {
                ...getEventTimes(task),
                title: task.title,
                description: task.notes || `Priority: ${task.priority || 'None'}\nPomodoros: ${task.pomodoroCount}`,
                location: 'Focusly',
                status: task.completed ? 'CONFIRMED' : 'TENTATIVE',
                busyStatus: 'BUSY',
                categories: task.priority ? [task.priority] : undefined,
            };

            // Add alarm for high priority tasks
            if (task.priority === 'high') {
                event.alarms = [{
                    action: 'display',
                    trigger: { hours: 1, before: true },
                    description: `Task starting soon: ${task.title}`,
                }];
            }

            return event;
        });

    const { error, value } = createEvents(events);

    if (error) {
        console.error('Error creating ICS file:', error);
        return;
    }

    // Download the ICS file
    const blob = new Blob([value!], { type: 'text/calendar;charset=utf-8' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);

    link.setAttribute('href', url);
    link.setAttribute('download', `focusly-tasks-${format(new Date(), 'yyyy-MM-dd')}.ics`);
    link.style.visibility = 'hidden';

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};

/**
 * Generates ICS content string for a single task.
 * Useful for sharing individual tasks or programmatic calendar integration.
 *
 * @param {Task} task - The task to generate ICS for
 * @returns {string | null} ICS content string, or null if task has no date
 *
 * @example
 * const icsContent = generateICSForTask(task);
 * if (icsContent) {
 *   // Use icsContent for sharing or integration
 * }
 */
export const generateICSForTask = (task: Task): string | null => {
    if (!task.startDate && !task.dueDate) {
        return null;
    }

    const { error, value } = createEvents([{
        ...getEventTimes(task),
        title: task.title,
        description: task.notes || `Priority: ${task.priority || 'None'}\nPomodoros: ${task.pomodoroCount}`,
        location: 'Focusly',
        status: task.completed ? 'CONFIRMED' : 'TENTATIVE',
        busyStatus: 'BUSY',
    }]);

    if (error) {
        console.error('Error creating ICS for task:', error);
        return null;
    }

    return value!;
};

/**
 * Generates calendar subscription data for incomplete tasks.
 * Returns ICS content that could be used for calendar subscriptions.
 * Note: Full subscription support requires backend endpoint implementation.
 *
 * @param {Task[]} tasks - Array of tasks to include in subscription
 * @returns {string | null} ICS content string, or null on error
 *
 * @example
 * const subscriptionData = generateCalendarSubscriptionData(tasks);
 * // Could be served from a backend endpoint as webcal://
 */
export const generateCalendarSubscriptionData = (tasks: Task[]) => {
    // This would typically generate a webcal:// URL that points to a backend endpoint
    // For now, we'll just generate the ICS content
    const events: EventAttributes[] = tasks
        .filter(task => canBeExported(task) && !task.completed)
        .map(task => ({
            ...getEventTimes(task),
            title: task.title,
            description: task.notes || '',
            status: 'TENTATIVE' as const,
        }));

    const { error, value } = createEvents(events);

    if (error) {
        console.error('Error creating subscription calendar:', error);
        return null;
    }

    return value;
};

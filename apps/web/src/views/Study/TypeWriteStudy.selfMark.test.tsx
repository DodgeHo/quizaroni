// @vitest-environment jsdom
import {
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { StudiedSet } from 'shared/types';
import { ShortcutProvider } from 'shared/keyboard/ShortcutRegistry';
import { useStudySessionStore } from 'state/stores/studySession';
import { useStudySettingsStore } from 'state/stores/studySettings';
import TypeWriteStudy from './TypeWriteStudy';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (k: string) => k }),
}));
// The real ones keep saving after a test ends.
const addPendingGrade = vi.hoisted(() => vi.fn(async () => 1));
vi.mock('state/local/repositories', () => ({
    cardProgressRepository: {
        addPendingGrade,
        applyPendingGrades: vi.fn(async () => undefined),
    },
}));
vi.mock('state/local/repositories/GamificationRepository', () => ({
    gamificationRepository: {
        getState: vi.fn(async () => undefined),
        saveState: vi.fn(async () => undefined),
        getCustomAchievements: vi.fn(async () => []),
    },
}));
vi.mock('state/local/sync/gamificationSync', () => ({
    pushGamificationToServer: vi.fn(async () => null),
    mergeGamificationFromUser: vi.fn((local) => local),
}));
vi.mock('state/local/sync/cardProgressSync', () => ({
    ensureCardProgressPulled: vi.fn(async () => undefined),
}));
vi.mock('state/local/answerQueue', () => ({
    enqueueAnswer: vi.fn(async () => undefined),
    completeAnswerSession: vi.fn(async () => undefined),
}));
vi.mock('state/local/sync/answerSync', () => ({
    flushPendingAnswers: vi.fn(async () => undefined),
}));
vi.mock('shared/utilities/confetti', () => ({ fireConfetti: vi.fn() }));

const SET = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const makeSet = (definitions: string[]) =>
    ({
        studysetUUID: SET,
        title: 'Math',
        cards: definitions.map((definition, i) => ({
            cardUUID: `card-${i}`,
            term: `term ${i}`,
            definition,
            notes: [],
        })),
    }) as unknown as StudiedSet;

const show = (definitions: string[], assignmentId?: string) => {
    const studyset = makeSet(definitions);
    return render(
        <QueryClientProvider client={new QueryClient()}>
            <MemoryRouter>
                <ShortcutProvider>
                    <TypeWriteStudy
                        studysetId={SET}
                        studyset={studyset}
                        cards={studyset.cards}
                        cardFilter=""
                        assignmentId={assignmentId}
                    />
                </ShortcutProvider>
            </MemoryRouter>
        </QueryClientProvider>
    );
};
const session = () => useStudySessionStore.getState().activeSession;
const button = (name: string) =>
    screen.findByRole('button', { name: `typeWriteStudy.${name}` });
const field = () => screen.getByLabelText('typeWriteStudy.answerLabel');

// The first load is slow, and shouldn't count against a test's time limit.
beforeAll(() => import('components/CardText/renderMath'), 30_000);
beforeEach(() => {
    localStorage.clear();
    addPendingGrade.mockClear();
    useStudySessionStore.setState({ activeSession: null });
    useStudySettingsStore.setState({ byMode: {} });
    vi.stubGlobal(
        'fetch',
        vi.fn(() => Promise.resolve(new Response('{}', { status: 401 })))
    );
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe('marking an answer with math yourself', () => {
    it.each([undefined, 'assignment-1'])(
        'records one answer for each card (assignment: %s)',
        async (assignmentId) => {
            show(['\\(x^2\\)', '\\(x^3\\)', '\\(x^4\\)'], assignmentId);
            fireEvent.click(await button('showAnswer'));
            // Nothing is recorded, and Enter doesn't skip the card.
            fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
            expect(session()).toMatchObject({
                answers: [],
                currentCardIndex: 0,
            });
            expect(document.activeElement?.getAttribute('aria-label')).toBe(
                'typeWriteStudy.correctAnswer'
            );

            const first = session()!.cards[0]!.cardUUID;
            fireEvent.click(await button('wasRight'));
            expect(session()?.answers).toMatchObject([
                { cardUUID: first, correct: true },
            ]);
            expect(session()?.score).toBeGreaterThan(0);
            await waitFor(() => expect(session()?.currentCardIndex).toBe(1));

            fireEvent.click(await button('showAnswer'));
            fireEvent.click(await button('wasWrong'));
            expect(session()?.answers.map((a) => a.correct)).toEqual([
                true,
                false,
            ]);
            expect(addPendingGrade).toHaveBeenCalledTimes(2);
        }
    );

    it('never shows the next answer before it is asked for', async () => {
        show(['\\(x^2\\)', '\\(x^3\\)']);
        fireEvent.click(await button('showAnswer'));
        const mark = await button('wasRight');
        const focused: Element[] = [];
        document.addEventListener('focusin', (e) =>
            focused.push(e.target as Element)
        );
        fireEvent.click(mark);
        await waitFor(() => expect(session()?.currentCardIndex).toBe(1));
        await button('showAnswer');
        expect(focused).toEqual([]);
    });

    it('shows the answer on Enter and keeps what was typed', async () => {
        show(['\\(x^2\\)', '\\(x^3\\)']);
        await button('showAnswer');
        fireEvent.change(field(), { target: { value: 'x squared' } });
        fireEvent.keyPress(field(), {
            key: 'Enter',
            charCode: 13,
            shiftKey: true,
        });
        expect(
            screen.queryByRole('button', { name: 'typeWriteStudy.wasRight' })
        ).toBeNull();
        fireEvent.keyPress(field(), { key: 'Enter', charCode: 13 });
        fireEvent.click(await button('wasRight'));
        expect(session()?.answers[0]).toMatchObject({ answer: 'x squared' });
    });

    it.each(['costs $5', '\\(\\frac{1}\\)'])(
        'still checks what is typed when the answer is %s',
        async (definition) => {
            show([definition, definition]);
            await screen.findByRole('button', { name: 'actions.submitAnswer' });
            expect(
                screen.queryByRole('button', {
                    name: 'typeWriteStudy.showAnswer',
                })
            ).toBeNull();
            fireEvent.change(field(), { target: { value: definition } });
            fireEvent.click(
                screen.getByRole('button', { name: 'actions.submitAnswer' })
            );
            expect(session()?.answers[0]).toMatchObject({ correct: true });
        }
    );
});

import { Box, Typography } from '@mui/material';
import { splitMath } from '@quizaroni/shared-types';
import CardText from 'components/CardText/CardText';
import { useMathRenderer } from 'components/CardText/useMathRenderer';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cardTextSx } from 'styles/cardText';

const DELAY = 300;

/** Shows a field's text as its card will, once it holds a formula. */
const MathPreview = ({ text }: { text: string }) => {
    const { t } = useTranslation();
    const [settled, setSettled] = useState(text);
    useEffect(() => {
        const timer = setTimeout(() => setSettled(text), DELAY);
        return () => clearTimeout(timer);
    }, [text]);

    const formulas = useMemo(
        () => splitMath(settled).filter(({ kind }) => kind !== 'text'),
        [settled]
    );
    const render = useMathRenderer(formulas.length > 0);
    const hasMistake = useMemo(
        () =>
            render !== null &&
            formulas.some(
                ({ kind, value }) => render(value, kind === 'display') === null
            ),
        [formulas, render]
    );
    if (formulas.length === 0) return null;
    return (
        <Box sx={{ mt: '0.75rem' }}>
            <Typography variant="caption" color="text.secondary" component="p">
                {t('create.mathPreview')}
            </Typography>
            <Typography component="div" sx={cardTextSx}>
                <CardText text={settled} />
            </Typography>
            {hasMistake && (
                <Typography
                    variant="caption"
                    color="text.secondary"
                    component="p"
                >
                    {t('create.mathMistake')}
                </Typography>
            )}
        </Box>
    );
};

export default MathPreview;

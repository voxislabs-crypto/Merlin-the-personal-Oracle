import React from 'react';
import { render, screen } from '@testing-library/react';
import { TodayWeatherBrief } from '@/components/dashboard/TodayWeatherBrief';

jest.mock('framer-motion', () => {
  const React = require('react');
  function passThrough({ children, ...props }: { children?: React.ReactNode }) {
    return React.createElement('div', props, children);
  }
  return {
    motion: {
      div: passThrough,
      section: passThrough,
    },
  };
});

function renderBrief(
  overrides: Partial<React.ComponentProps<typeof TodayWeatherBrief>> = {},
) {
  return render(
    <TodayWeatherBrief
      intensity={42}
      date="2026-11-16"
      story="Engine story stays."
      todayMove="Engine move stays."
      themeId="open-day"
      themeLabel="An open day"
      {...overrides}
    />,
  );
}

describe('TodayWeatherBrief polish presentation', () => {
  it('shows the chart line and the personal line when they differ', () => {
    renderBrief({
      chartWhy: 'The Moon square is the chart hit.',
      whyThisPerson: 'This lands on the private standard.',
    });

    expect(screen.getByText('The Moon square is the chart hit.')).toBeVisible();
    expect(screen.getByText('This lands on the private standard.')).toBeVisible();
  });

  it('does not repeat a line that is both the chart read and the personal read', () => {
    renderBrief({
      chartWhy: 'The same sentence.',
      whyThisPerson: 'The same sentence.',
    });

    expect(screen.getAllByText('The same sentence.')).toHaveLength(1);
  });

  it('keeps the watch and tension lines visible while Core and Mask is closed', () => {
    renderBrief({
      themeId: 'fog-clarity',
      themeLabel: 'Clarity is thin',
      chartWhy: 'The chart still explains the fog.',
      whyThisPerson: 'The private read wants the fog named.',
      watchFor: 'Between 2 and 4, notice the snap.',
      tensionLine: 'The private read and the public face want different speeds.',
    });

    const disclosure = screen.getByText('Core and Mask').closest('details');
    expect(disclosure).not.toHaveAttribute('open');
    expect(disclosure).not.toHaveTextContent('Between 2 and 4, notice the snap.');
    expect(disclosure).not.toHaveTextContent(
      'The private read and the public face want different speeds.',
    );
    expect(screen.getByText('Between 2 and 4, notice the snap.')).toBeVisible();
    expect(
      screen.getByText('The private read and the public face want different speeds.'),
    ).toBeVisible();
    expect(screen.getByText('The private read wants the fog named.')).not.toBeVisible();
  });

  it('shows the engine lines when polish is absent', () => {
    renderBrief({
      chartWhy: 'Engine chart explanation.',
      whyThisPerson: 'Engine personal line.',
      behaviorTell: 'Engine behavior tell.',
      watchFor: 'Engine watch window.',
      tensionLine: 'Engine tension line.',
      operationalTension: 'Unused operational tension.',
    });

    expect(screen.getByText('Engine chart explanation.')).toBeVisible();
    expect(screen.getByText('Engine personal line.')).toBeVisible();
    expect(screen.getByText('Engine behavior tell.')).toBeVisible();
    expect(screen.queryByText('Engine watch window.')).not.toBeInTheDocument();
    expect(screen.getByText('Engine tension line.')).toBeVisible();
    expect(screen.queryByText('Unused operational tension.')).not.toBeInTheDocument();
  });

  it('keeps the engine story and move beside the polished lines', () => {
    const { rerender } = renderBrief();
    expect(screen.getByText('Engine story stays.')).toBeVisible();
    expect(screen.getByText('Engine move stays.')).toBeVisible();

    rerender(
      <TodayWeatherBrief
        intensity={42}
        date="2026-11-16"
        story="Engine story stays."
        todayMove="Engine move stays."
        themeId="open-day"
        themeLabel="An open day"
        chartWhy="Polished chart explanation."
        watchFor="Polished watch line."
        tensionLine="Polished tension line."
      />,
    );

    expect(screen.getByText('Engine move stays.')).toBeVisible();
    expect(screen.getByText("Today's move")).toBeVisible();
    expect(screen.getByText('Polished chart explanation.')).toBeVisible();
    expect(screen.getByText('Polished watch line.')).toBeVisible();
    expect(screen.getByText('Polished tension line.')).toBeVisible();
    expect(screen.queryByText('Engine story stays.')).not.toBeInTheDocument();
  });
});

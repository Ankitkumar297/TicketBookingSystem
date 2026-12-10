import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'

it('renders with React Testing Library', () => {
  render(<h1>Test environment ready</h1>)
  expect(screen.getByRole('heading', { name: 'Test environment ready' })).toBeInTheDocument()
})

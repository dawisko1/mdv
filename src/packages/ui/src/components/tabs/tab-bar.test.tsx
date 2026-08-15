import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TabBar } from './tab-bar'

const items = [
  { id: 'a', title: 'guide.xml' },
  { id: 'b', title: 'notes.xml', dirty: true },
]

describe('TabBar', () => {
  it('marks the active tab', () => {
    render(<TabBar items={items} activeId="b" onSelect={jest.fn()} onClose={jest.fn()} />)

    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('notes.xml')
  })

  it('shows an indicator for unsaved changes', () => {
    render(<TabBar items={items} activeId="a" onSelect={jest.fn()} onClose={jest.fn()} />)

    expect(screen.getByLabelText('unsaved changes')).toBeInTheDocument()
  })

  it('reports selection and closing separately', async () => {
    const onSelect = jest.fn()
    const onClose = jest.fn()
    render(<TabBar items={items} activeId="a" onSelect={onSelect} onClose={onClose} />)

    await userEvent.click(screen.getByText('notes.xml'))
    expect(onSelect).toHaveBeenCalledWith('b')

    await userEvent.click(screen.getByLabelText('Close notes.xml'))
    expect(onClose).toHaveBeenCalledWith('b')
    expect(onSelect).toHaveBeenCalledTimes(1)
  })
})

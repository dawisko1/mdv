import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TreeView } from '@xmled/ui'

const items = [
  {
    id: 'root',
    label: 'chapters',
    children: [{ id: 'child', label: 'intro.xml', detail: 'draft' }],
  },
]

describe('TreeView', () => {
  it('hides children until the branch is expanded', async () => {
    render(<TreeView label="Files" items={items} onSelect={jest.fn()} />)

    expect(screen.queryByText('intro.xml')).not.toBeInTheDocument()

    await userEvent.click(screen.getByText('chapters'))
    expect(screen.getByText('intro.xml')).toBeInTheDocument()
  })

  it('renders branches expanded when asked to', () => {
    render(<TreeView label="Files" items={items} defaultExpanded={['root']} onSelect={jest.fn()} />)

    expect(screen.getByText('intro.xml')).toBeInTheDocument()
    expect(screen.getByText('draft')).toBeInTheDocument()
  })

  it('reports the identifier of the activated row', async () => {
    const onSelect = jest.fn()
    render(<TreeView label="Files" items={items} defaultExpanded={['root']} onSelect={onSelect} />)

    await userEvent.click(screen.getByText('intro.xml'))

    expect(onSelect).toHaveBeenCalledWith('child')
  })

  it('expands a branch from the arrow without activating the row', async () => {
    const onSelect = jest.fn()
    render(<TreeView label="Files" items={items} onSelect={onSelect} />)

    await userEvent.click(screen.getByRole('button', { name: 'Expand chapters' }))

    // The arrow used to be decoration, so the click reached the row underneath
    // and counted as activating the node. In the outline that navigates to the
    // editor, which left no way to open a node and read what is inside it.
    expect(screen.getByText('intro.xml')).toBeInTheDocument()
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('collapses a branch from the arrow', async () => {
    const onSelect = jest.fn()
    render(<TreeView label="Files" items={items} defaultExpanded={['root']} onSelect={onSelect} />)

    await userEvent.click(screen.getByRole('button', { name: 'Collapse chapters' }))

    expect(screen.queryByText('intro.xml')).not.toBeInTheDocument()
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('gives a leaf no arrow to press', () => {
    render(<TreeView label="Files" items={items} defaultExpanded={['root']} onSelect={jest.fn()} />)

    expect(screen.getAllByRole('button')).toHaveLength(1)
  })

  it('marks the selected row for assistive technology', () => {
    render(
      <TreeView
        label="Files"
        items={items}
        defaultExpanded={['root']}
        selectedId="child"
        onSelect={jest.fn()}
      />,
    )

    expect(screen.getByText('intro.xml').closest('[role="treeitem"]')).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })
})

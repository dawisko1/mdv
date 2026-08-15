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

import { asText, type ContainerEvent } from './capability'
import { BindingNotFoundError, CircularDependencyError, ServiceContainer } from './container'
import { installProviders, type ServiceProvider } from './provider'
import { token } from './token'

interface Clock {
  now(): number
}

interface Greeter {
  greet(): string
}

const ClockToken = token<Clock>('Clock')
const GreeterToken = token<Greeter>('Greeter')

describe('ServiceContainer', () => {
  it('resolves a binding through its abstraction', () => {
    const container = new ServiceContainer()
    container.value(ClockToken, { now: () => 42 })
    container.bind(GreeterToken, (c) => ({ greet: () => `at ${c.resolve(ClockToken).now()}` }))

    expect(container.resolve(GreeterToken).greet()).toBe('at 42')
  })

  it('builds transient bindings on every resolution', () => {
    const container = new ServiceContainer()
    let built = 0
    container.bind(ClockToken, () => {
      built += 1
      return { now: () => built }
    })

    container.resolve(ClockToken)
    container.resolve(ClockToken)
    expect(built).toBe(2)
  })

  it('caches singletons', () => {
    const container = new ServiceContainer()
    let built = 0
    container.singleton(ClockToken, () => {
      built += 1
      return { now: () => built }
    })

    expect(container.resolve(ClockToken)).toBe(container.resolve(ClockToken))
    expect(built).toBe(1)
  })

  it('reports unknown abstractions', () => {
    expect(() => new ServiceContainer().resolve(ClockToken)).toThrow(BindingNotFoundError)
  })

  it('detects cycles', () => {
    const container = new ServiceContainer()
    container.bind(ClockToken, (c) => {
      c.resolve(GreeterToken)
      return { now: () => 0 }
    })
    container.bind(GreeterToken, (c) => {
      c.resolve(ClockToken)
      return { greet: () => '' }
    })

    expect(() => container.resolve(ClockToken)).toThrow(CircularDependencyError)
  })

  it('inherits parent bindings in a scope and overrides them locally', () => {
    const container = new ServiceContainer()
    container.value(ClockToken, { now: () => 1 })
    const scope = container.createScope()
    scope.value(ClockToken, { now: () => 2 })

    expect(container.resolve(ClockToken).now()).toBe(1)
    expect(scope.resolve(ClockToken).now()).toBe(2)
  })

  it('registers every provider before booting any of them', async () => {
    const order: string[] = []
    const providers: ServiceProvider[] = [
      {
        name: 'a',
        register: (c) => {
          order.push('register:a')
          c.value(ClockToken, { now: () => 0 })
        },
        boot: () => {
          order.push('boot:a')
        },
      },
      {
        name: 'b',
        register: () => order.push('register:b'),
        boot: () => {
          order.push('boot:b')
        },
      },
    ]

    await installProviders(new ServiceContainer(), providers)
    expect(order).toEqual(['register:a', 'register:b', 'boot:a', 'boot:b'])
  })
})

describe('what a container says about itself', () => {
  it('announces every binding', () => {
    const container = new ServiceContainer()
    const heard: ContainerEvent[] = []
    container.lifecycle.subscribe((event) => heard.push(event))

    container.value(token<string>('a'), 'x')

    expect(heard).toContainEqual({ kind: 'bound', token: expect.stringContaining('a') })
  })

  it('announces a capability the moment it is offered', () => {
    const container = new ServiceContainer()
    const heard: ContainerEvent[] = []
    container.lifecycle.subscribe((event) => heard.push(event))

    container.capability({
      id: 'demo.greet',
      summary: 'Says hello.',
      inputs: [],
      invoke: async () => 'hello',
    })

    expect(heard).toContainEqual({ kind: 'capability-registered', capability: 'demo.greet' })
  })

  it('lists the capabilities that were offered, and invokes one', async () => {
    const container = new ServiceContainer()
    container.capability({
      id: 'demo.greet',
      summary: 'Says hello.',
      inputs: [{ name: 'name', summary: 'Who to greet', type: 'string', required: true }],
      invoke: async (input) => `hello ${asText(input.name)}`,
    })

    const [only] = container.capabilities()
    expect(only?.id).toBe('demo.greet')
    expect(await only?.invoke({ name: 'author' })).toBe('hello author')
  })

  it('offers nothing when nothing was installed', () => {
    // The point of registering at runtime: what is not installed contributes
    // nothing, rather than leaving a hole in a list maintained elsewhere.
    expect(new ServiceContainer().capabilities()).toEqual([])
  })

  it('lets a scope see what its parent offered', () => {
    const root = new ServiceContainer()
    root.capability({ id: 'demo.a', summary: 'a', inputs: [], invoke: async () => null })
    const scope = root.createScope()
    scope.capability({ id: 'demo.b', summary: 'b', inputs: [], invoke: async () => null })

    expect(scope.capabilities().map((capability) => capability.id)).toEqual(['demo.a', 'demo.b'])
    expect(root.capabilities().map((capability) => capability.id)).toEqual(['demo.a'])
  })

  it('carries a scope’s announcements up to the root', () => {
    const root = new ServiceContainer()
    const heard: ContainerEvent[] = []
    root.lifecycle.subscribe((event) => heard.push(event))

    root.createScope().capability({
      id: 'demo.scoped',
      summary: 'scoped',
      inputs: [],
      invoke: async () => null,
    })

    expect(heard).toContainEqual({ kind: 'capability-registered', capability: 'demo.scoped' })
  })
})

describe('installing providers', () => {
  /** A provider that records the order it was called in. */
  function recorder(name: string, order: string[]): ServiceProvider {
    return {
      name,
      register: () => order.push(`${name}:register`),
      boot: () => {
        order.push(`${name}:boot`)
      },
    }
  }

  it('announces each provider, then that the container is booted', async () => {
    const container = new ServiceContainer()
    const heard: ContainerEvent[] = []
    container.lifecycle.subscribe((event) => heard.push(event))

    await installProviders(container, [recorder('one', []), recorder('two', [])])

    expect(heard.filter((event) => event.kind !== 'bound')).toEqual([
      { kind: 'provider-registered', provider: 'one' },
      { kind: 'provider-registered', provider: 'two' },
      { kind: 'provider-booted', provider: 'one' },
      { kind: 'provider-booted', provider: 'two' },
      { kind: 'booted', providers: ['one', 'two'] },
    ])
  })

  it('says it is booted only once every provider has run', async () => {
    const container = new ServiceContainer()
    const order: string[] = []
    container.lifecycle.subscribe((event) => {
      if (event.kind === 'booted') {
        order.push('booted')
      }
    })

    await installProviders(container, [recorder('one', order), recorder('two', order)])

    // Anything waiting for a complete application — the agent reading the
    // capabilities it may use — has no other point to wait for.
    expect(order[order.length - 1]).toBe('booted')
  })
})

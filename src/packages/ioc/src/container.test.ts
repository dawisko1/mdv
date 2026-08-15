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

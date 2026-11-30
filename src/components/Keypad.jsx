import { useEffect, useState } from 'react'
import { VStack } from '@astryxdesign/core/VStack'
import { Grid } from '@astryxdesign/core/Grid'
import { Button } from '@astryxdesign/core/Button'
import { Text } from '@astryxdesign/core/Text'

// Fallback input after the second failed attempt (or whenever the caller opens it).
const MAX = { id: 5, mobile: 10, otp: 4, last4: 4 }
const PREFIX = { id: 'TN-2026-', mobile: '+91 ', otp: 'OTP ', last4: 'XXXXXX' }

export default function Keypad({ kind, labels, onSubmit }) {
  const [digits, setDigits] = useState('')
  useEffect(() => setDigits(''), [kind])
  const max = MAX[kind] || 4
  const press = (d) => setDigits((x) => (x.length < max ? x + d : x))
  const submit = () => {
    if (digits.length !== max) return
    // the ID keypad fills only the 5-digit serial; the 2026 prefix is fixed
    const text = kind === 'id' ? `2026${digits}` : digits
    onSubmit(text, `${PREFIX[kind]}${digits}`)
    setDigits('')
  }
  return (
    <VStack gap={2} role="group" aria-label="Keypad">
      <div className="mv-keypad-display" aria-live="polite">
        <Text type="large" weight="semibold" hasTabularNumbers color="secondary">{PREFIX[kind]}</Text>
        <Text type="large" weight="semibold" hasTabularNumbers>{digits}</Text>
        <Text type="large" hasTabularNumbers color="secondary">{'·'.repeat(max - digits.length)}</Text>
      </div>
      <Grid columns={3} gap={2}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <Button key={d} label={d} size="lg" onClick={() => press(d)} />
        ))}
        <Button label={labels.back} size="lg" variant="ghost" onClick={() => setDigits((x) => x.slice(0, -1))} />
        <Button label="0" size="lg" onClick={() => press('0')} />
        <Button label={labels.ok} size="lg" variant="primary" isDisabled={digits.length !== max} onClick={submit} />
      </Grid>
    </VStack>
  )
}

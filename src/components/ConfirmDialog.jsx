import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { VStack } from '@astryxdesign/core/VStack'
import { HStack } from '@astryxdesign/core/HStack'
import { Text } from '@astryxdesign/core/Text'
import { Button } from '@astryxdesign/core/Button'

// Every consequential official action (publish an update, mark work complete, schedule a follow-up,
// mark a statement reviewed) shows this first. Nothing is saved until "Confirm" - by click or by saying
// "confirm" - so a misheard voice command can never silently change a record.
export default function ConfirmDialog({ title, lines = [], confirmLabel = 'Confirm', onConfirm, onCancel }) {
  const close = (open) => { if (!open) onCancel() }
  return (
    <Dialog isOpen onOpenChange={close} purpose="form" width={520}>
      <DialogHeader title={title} onOpenChange={close} />
      <VStack gap={3} padding={5}>
        {lines.map((l, i) =>
          l.quote ? (
            <blockquote key={i} className="mv-quote"><Text type="large" weight="medium">{l.text}</Text></blockquote>
          ) : (
            <Text key={i} color={l.muted ? 'secondary' : 'primary'} display="block">{l.text}</Text>
          ),
        )}
        <Text type="supporting" color="secondary" display="block">
          Say “confirm” or “cancel”, or use the buttons. Nothing is saved until you confirm.
        </Text>
        <HStack justify="end" gap={2}>
          <Button variant="ghost" label="Cancel" onClick={onCancel} />
          <Button variant="primary" label={confirmLabel} onClick={onConfirm} />
        </HStack>
      </VStack>
    </Dialog>
  )
}

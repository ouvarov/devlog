'use client'

import { type FC, useEffect, useRef, useState } from 'react'

import type { DraftTaskProposal } from '@devlog/shared'

import { Button } from '@/components/Button/Button'
import { Dialog } from '@/components/Dialog/Dialog'
import { DraftTaskPanel } from '@/components/DraftTaskPanel/DraftTaskPanel'
import { NewTabTaskLink } from '@/components/NewTabTaskLink/NewTabTaskLink'
import { TaskForm } from '@/components/TaskForm/TaskForm'
import { useCreateTask } from '@/hooks/useCreateTask'
import type { AddTaskDraft } from '@/types/draftTask'
import type { TaskFormValues } from '@/types/taskForm'
import { EMPTY_ADD_TASK_DRAFT, applyProposal, makeTopLevel, toNewTaskInput } from '@/utils/addTask'
import { getSubmitErrors } from '@/utils/taskForm'

import styles from './AddTaskButton.module.scss'

type AddTaskButtonProps = {
  parentId?: number
}

type DialogView = 'form' | 'assist'

const FIELD_SELECTOR = 'input, textarea, select'
const FORM_FOCUS_ORDER = [FIELD_SELECTOR]
const ASSIST_FOCUS_ORDER = ['[data-phase-focus]', '[tabindex="-1"]', FIELD_SELECTOR]

const focusFirstMatch = (container: HTMLElement | null, selectors: readonly string[]) =>
  selectors
    .map((selector) => container?.querySelector<HTMLElement>(selector))
    .find(Boolean)
    ?.focus()

const AddTaskButton: FC<AddTaskButtonProps> = ({ parentId }) => {
  const [isOpen, setIsOpen] = useState(false)
  const [view, setView] = useState<DialogView>('form')
  const [draft, setDraft] = useState<AddTaskDraft>(EMPTY_ADD_TASK_DRAFT)
  const [formKey, setFormKey] = useState(0)
  const formViewRef = useRef<HTMLDivElement>(null)
  const assistViewRef = useRef<HTMLDivElement>(null)
  const { mutateAsync: createTask } = useCreateTask()

  const isSubtask = parentId !== undefined
  const label = isSubtask ? 'Add subtask' : 'New task'
  const { parent: formParent, duplicateOf } = draft
  const heading = isSubtask || formParent ? 'New subtask' : 'New task'

  const handleClose = () => {
    setIsOpen(false)
    setView('form')
    setDraft(EMPTY_ADD_TASK_DRAFT)
  }

  const handleApply = (proposal: DraftTaskProposal) => {
    setDraft(applyProposal(proposal))
    setFormKey((key) => key + 1)
    setView('form')
  }

  const handleMakeTopLevel = () => {
    setDraft(makeTopLevel)
    focusFirstMatch(formViewRef.current, FORM_FOCUS_ORDER)
  }

  const handleSubmit = async (values: TaskFormValues) => {
    const input = toNewTaskInput(values, parentId, draft)
    if (!input.success) return input.errors

    try {
      await createTask(input.data)
      handleClose()
      return null
    } catch (error) {
      return getSubmitErrors(error)
    }
  }

  useEffect(() => {
    if (view === 'form') focusFirstMatch(formViewRef.current, FORM_FOCUS_ORDER)
    else focusFirstMatch(assistViewRef.current, ASSIST_FOCUS_ORDER)
  }, [isOpen, view, formKey])

  return (
    <>
      <Button variant={isSubtask ? 'secondary' : 'primary'} onClick={() => setIsOpen(true)}>
        {label}
      </Button>
      <Dialog isOpen={isOpen} heading={heading} onClose={handleClose}>
        <div ref={formViewRef} className={styles.formView} hidden={view !== 'form'}>
          {!isSubtask && (
            <div className={styles.assist}>
              <Button onClick={() => setView('assist')}>Help me write it</Button>
            </div>
          )}
          {formParent && (
            <div className={styles.note}>
              <p className={styles.noteText}>
                Subtask of{' '}
                <NewTabTaskLink
                  id={formParent.id}
                  title={formParent.title}
                  className={styles.noteLink}
                />
              </p>
              <Button variant="ghost" onClick={handleMakeTopLevel}>
                Make it top-level
              </Button>
            </div>
          )}
          {duplicateOf && (
            <div className={styles.note}>
              <p className={styles.noteText}>
                Possible duplicate of{' '}
                <NewTabTaskLink
                  id={duplicateOf.id}
                  title={duplicateOf.title}
                  className={styles.noteLink}
                />
              </p>
            </div>
          )}
          <TaskForm
            key={formKey}
            initialValues={draft.values}
            submitLabel="Create"
            onSubmit={handleSubmit}
            onCancel={handleClose}
          />
        </div>
        {!isSubtask && (
          <div ref={assistViewRef} hidden={view !== 'assist'}>
            <DraftTaskPanel onApply={handleApply} onBack={() => setView('form')} />
          </div>
        )}
      </Dialog>
    </>
  )
}

export { AddTaskButton }

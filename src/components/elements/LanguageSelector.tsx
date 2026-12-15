import {
  Menu,
  MenuButton,
  MenuItem,
  MenuItems,
  Transition,
} from '@headlessui/react';
import { ChevronDownIcon } from '@heroicons/react/24/solid';
import classNames from 'classnames';
import { Fragment } from 'react';
import {
  Language,
  LANGUAGE_LABELS,
  useSetUserLangSetting,
  useUserLangSetting,
} from '../../context/UserDataContext/properties/simpleProperties';

const DEFAULT_LANGUAGE_OPTIONS = ['cpp', 'java', 'py'] as const;

/**
 * Dropdown menu for switching the user's preferred programming language.
 */
export default function LanguageSelector({
  options = DEFAULT_LANGUAGE_OPTIONS,
}: {
  options?: readonly Language[];
} = {}): JSX.Element {
  const lang = useUserLangSetting();
  const setLang = useSetUserLangSetting();

  return (
    <Menu as="div" className="relative inline-block text-left">
      {({ open }) => (
        <>
          <div className="-mt-1">
            <MenuButton
              className="-mx-1 inline-flex w-full items-center rounded-md px-1 text-sm font-medium text-gray-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-gray-50 focus:outline-hidden dark:text-gray-200 dark:focus:ring-offset-gray-900"
              style={{ width: 'fit-content' }}
            >
              Language: {LANGUAGE_LABELS[lang]}
              <ChevronDownIcon
                className="-mr-1 ml-1 h-5 w-5 text-gray-500 dark:text-gray-400"
                aria-hidden="true"
              />
            </MenuButton>
          </div>

          <Transition
            show={open}
            as={Fragment}
            enter="transition ease-out duration-100"
            enterFrom="transform opacity-0 scale-95"
            enterTo="transform opacity-100 scale-100"
            leave="transition ease-in duration-75"
            leaveFrom="transform opacity-100 scale-100"
            leaveTo="transform opacity-0 scale-95"
          >
            <MenuItems
              static
              className="absolute left-0 z-10 mt-2 w-56 origin-top-left rounded-md bg-white shadow-lg ring-1 ring-black/5 focus:outline-hidden dark:bg-gray-800"
            >
              <div className="py-1">
                {options.map(option => (
                  <MenuItem key={option}>
                    {({ active }) => (
                      <button
                        type="button"
                        className={classNames(
                          active
                            ? 'bg-gray-100 text-gray-900 dark:bg-gray-700 dark:text-gray-100'
                            : 'text-gray-700 dark:text-gray-300',
                          'block w-full px-4 py-2 text-left text-sm focus:outline-hidden'
                        )}
                        onClick={() => setLang(option)}
                      >
                        {LANGUAGE_LABELS[option]}
                      </button>
                    )}
                  </MenuItem>
                ))}
              </div>
            </MenuItems>
          </Transition>
        </>
      )}
    </Menu>
  );
}

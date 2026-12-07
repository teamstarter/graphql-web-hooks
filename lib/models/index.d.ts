/**
 * The models of the library. They are created once per process, by the first
 * call: the database given to the later calls is ignored.
 */
export default function getModels({ dbConfig, sequelizeInstance, }: {
    dbConfig?: any;
    sequelizeInstance?: any;
}): any;
